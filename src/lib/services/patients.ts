import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { patientProfile, user } from "@/lib/db/schema";
import type { ProfileInput } from "@/lib/validation";
import { recordActivity } from "./activity";
import { DomainError } from "./errors";

/** Creates the patient profile once, at the end of sign-up. */
export async function createProfile(db: Database, userId: string, input: ProfileInput): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ userId: patientProfile.userId })
      .from(patientProfile)
      .where(eq(patientProfile.userId, userId))
      .limit(1);
    if (existing) throw new DomainError("Your profile already exists");

    await tx.insert(patientProfile).values({ userId, ...input, termsAcceptedAt: new Date() });
    await tx
      .update(user)
      .set({ name: `${input.firstName} ${input.lastName}`, updatedAt: new Date() })
      .where(eq(user.id, userId));
    await recordActivity(tx, { patientId: userId, type: "profile.created", summary: "Account created" });
  });
}

export async function updateProfile(db: Database, userId: string, input: ProfileInput): Promise<void> {
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(patientProfile)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(patientProfile.userId, userId))
      .returning({ userId: patientProfile.userId });
    if (updated.length === 0) throw new DomainError("Profile not found");
    await tx
      .update(user)
      .set({ name: `${input.firstName} ${input.lastName}`, updatedAt: new Date() })
      .where(eq(user.id, userId));
    await recordActivity(tx, { patientId: userId, type: "profile.updated", summary: "Profile details updated" });
  });
}
