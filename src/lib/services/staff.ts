import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { account, expert, session, staffInvitation, staffMember, user } from "@/lib/db/schema";
import { DomainError, NotFoundError } from "./errors";

/*
 * CrossDx staff. Admins invite people by email with a role; the invitee opens the
 * link, sets a password and can then sign in. There is no public staff sign-up.
 */

export const STAFF_ROLES = ["admin", "case_manager", "specialist"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Admin",
  case_manager: "Case manager",
  specialist: "Specialist",
};

export const INVITATION_DAYS = 7;
export const MIN_PASSWORD_LENGTH = 10;

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const normaliseEmail = (email: string) => email.trim().toLowerCase();

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

/** Where a staff member lands after signing in. */
export function staffHome(role: StaffRole): string {
  return role === "specialist" ? "/specialist" : "/team";
}

export type StaffContext = { userId: string; name: string; email: string; role: StaffRole; expertId: string | null };

/** The signed-in user's staff role, or null if they aren't (active) staff. */
export async function getStaffMember(db: Database, userId: string): Promise<StaffContext | null> {
  const [row] = await db
    .select({ userId: staffMember.userId, role: staffMember.role, expertId: staffMember.expertId, active: staffMember.active, name: user.name, email: user.email })
    .from(staffMember)
    .innerJoin(user, eq(user.id, staffMember.userId))
    .where(eq(staffMember.userId, userId))
    .limit(1);
  if (!row || !row.active) return null;
  return { userId: row.userId, name: row.name, email: row.email, role: row.role, expertId: row.expertId };
}

export type NewInvitation = {
  email: string;
  name: string;
  role: StaffRole;
  /** For a specialist: an existing expert record to link, or the details to create one. */
  expertId?: string | null;
  specialty?: string | null;
  subspecialty?: string | null;
  position?: string | null;
  createdBy?: string | null;
};

/** Creates an invitation and returns its one-time token (only a hash is stored). */
export async function inviteStaff(db: Database, input: NewInvitation): Promise<{ id: string; token: string }> {
  const email = normaliseEmail(input.email);
  const name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DomainError("Enter a valid email address");
  if (!name) throw new DomainError("Enter the person's name");
  if (!isStaffRole(input.role)) throw new DomainError("Choose a role");

  return db.transaction(async (tx) => {
    const [existingUser] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    if (existingUser) throw new DomainError("Someone with this email already has an account");
    const [pending] = await tx
      .select({ id: staffInvitation.id })
      .from(staffInvitation)
      .where(and(eq(staffInvitation.email, email), isNull(staffInvitation.acceptedAt), isNull(staffInvitation.revokedAt), gt(staffInvitation.expiresAt, new Date())))
      .limit(1);
    if (pending) throw new DomainError("This email already has an open invitation; cancel it first to send a new one");

    let expertId: string | null = null;
    if (input.role === "specialist") {
      if (input.expertId) {
        if (!isUuid(input.expertId)) throw new DomainError("Choose a specialist from the list");
        const [found] = await tx.select({ id: expert.id }).from(expert).where(eq(expert.id, input.expertId)).limit(1);
        if (!found) throw new DomainError("Choose a specialist from the list");
        const [linked] = await tx.select({ id: staffMember.userId }).from(staffMember).where(eq(staffMember.expertId, input.expertId)).limit(1);
        if (linked) throw new DomainError("This specialist already has an account");
        expertId = input.expertId;
      } else {
        const specialty = input.specialty?.trim();
        if (!specialty) throw new DomainError("Enter the specialist's specialty");
        const clean = (v?: string | null) => (v?.trim() ? v.trim() : null);
        const [created] = await tx
          .insert(expert)
          .values({ name, specialty, subspecialty: clean(input.subspecialty), position: clean(input.position) })
          .returning({ id: expert.id });
        expertId = created!.id;
      }
    }

    const token = randomBytes(32).toString("base64url");
    const [created] = await tx
      .insert(staffInvitation)
      .values({
        email,
        name,
        role: input.role,
        expertId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
        createdBy: input.createdBy ?? null,
      })
      .returning({ id: staffInvitation.id });
    return { id: created!.id, token };
  });
}

/** An invitation that can still be accepted, or null. */
export async function findOpenInvitation(db: Database, token: string) {
  if (!token || token.length > 100) return null;
  const [row] = await db.select().from(staffInvitation).where(eq(staffInvitation.tokenHash, hashToken(token))).limit(1);
  if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= new Date()) return null;
  return row;
}

/** The invitee sets a password: creates their account and staff role. Returns their email, to sign them in. */
export async function acceptInvitation(db: Database, input: { token: string; password: string }): Promise<{ email: string; role: StaffRole }> {
  if (input.password.length < MIN_PASSWORD_LENGTH) throw new DomainError(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
  if (input.password.length > 128) throw new DomainError("Use at most 128 characters");
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(staffInvitation)
      .where(eq(staffInvitation.tokenHash, hashToken(input.token)))
      .for("update")
      .limit(1);
    if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= new Date()) {
      throw new DomainError("This invitation has expired or was already used. Ask an admin for a new one.");
    }
    const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, invitation.email)).limit(1);
    if (existing) throw new DomainError("Someone with this email already has an account");
    const userId = randomUUID();
    await tx.insert(user).values({ id: userId, name: invitation.name, email: invitation.email, emailVerified: true });
    await tx.insert(account).values({ id: randomUUID(), accountId: userId, providerId: "credential", userId, password: passwordHash });
    await tx.insert(staffMember).values({ userId, role: invitation.role, expertId: invitation.expertId });
    await tx.update(staffInvitation).set({ acceptedAt: new Date() }).where(eq(staffInvitation.id, invitation.id));
    return { email: invitation.email, role: invitation.role };
  });
}

export async function revokeInvitation(db: Database, invitationId: string): Promise<void> {
  if (!isUuid(invitationId)) throw new NotFoundError("Invitation");
  await db
    .update(staffInvitation)
    .set({ revokedAt: new Date() })
    .where(and(eq(staffInvitation.id, invitationId), isNull(staffInvitation.acceptedAt), isNull(staffInvitation.revokedAt)));
}

/** Turns a staff account off (signing them out everywhere) or back on. Nobody can turn off their own. */
export async function setStaffActive(db: Database, input: { userId: string; active: boolean; by: string }): Promise<void> {
  if (input.userId === input.by && !input.active) throw new DomainError("You can't deactivate your own account");
  await db.transaction(async (tx) => {
    const [member] = await tx.select().from(staffMember).where(eq(staffMember.userId, input.userId)).for("update").limit(1);
    if (!member) throw new NotFoundError("Staff member");
    if (!input.active && member.role === "admin") {
      const [others] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(staffMember)
        .where(and(eq(staffMember.role, "admin"), eq(staffMember.active, true)));
      if ((others?.value ?? 0) <= 1) throw new DomainError("CrossDx needs at least one active admin");
    }
    await tx.update(staffMember).set({ active: input.active }).where(eq(staffMember.userId, input.userId));
    if (!input.active) await tx.delete(session).where(eq(session.userId, input.userId));
  });
}

export async function listStaff(db: Database) {
  return db
    .select({
      userId: staffMember.userId,
      role: staffMember.role,
      active: staffMember.active,
      createdAt: staffMember.createdAt,
      name: user.name,
      email: user.email,
      specialty: expert.specialty,
    })
    .from(staffMember)
    .innerJoin(user, eq(user.id, staffMember.userId))
    .leftJoin(expert, eq(expert.id, staffMember.expertId))
    .orderBy(desc(staffMember.active), asc(staffMember.role), asc(user.name));
}

export async function listOpenInvitations(db: Database) {
  return db
    .select()
    .from(staffInvitation)
    .where(and(isNull(staffInvitation.acceptedAt), isNull(staffInvitation.revokedAt), gt(staffInvitation.expiresAt, new Date())))
    .orderBy(desc(staffInvitation.createdAt));
}

/** Expert records without an account, which a specialist invitation can be linked to. */
export async function listUnlinkedExperts(db: Database) {
  return db
    .select({ id: expert.id, name: expert.name, specialty: expert.specialty })
    .from(expert)
    .leftJoin(staffMember, eq(staffMember.expertId, expert.id))
    .where(isNull(staffMember.userId))
    .orderBy(asc(expert.name));
}
