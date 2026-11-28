import { verifyPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { account, session, staffInvitation, user } from "@/lib/db/schema";
import { TestPaymentProvider } from "@/lib/payments/test-provider";
import { listCaseOpinions } from "@/lib/queries/cases";
import { canStaffOpenRequest, listAccessLog, logAccess } from "@/lib/services/access";
import {
  addOpinionImage,
  chooseSpecialists,
  declineAssignment,
  removeOpinionImage,
  saveOpinionDraft,
  startAssignment,
  startReview,
  submitOpinion,
} from "@/lib/services/case-workflow";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { payInvoice } from "@/lib/services/invoices";
import { addScanFile, confirmRequestFiles, createRequest, saveRequestQuestions, submitRequest } from "@/lib/services/requests";
import { getMyAssignment, listMyAssignments, listScanFrames } from "@/lib/services/specialist";
import {
  acceptInvitation,
  findOpenInvitation,
  getStaffMember,
  inviteStaff,
  listStaff,
  revokeInvitation,
  setStaffActive,
  type StaffContext,
} from "@/lib/services/staff";
import { addExpert } from "@/lib/services/team";
import type { SmsSender } from "@/lib/sms";
import { createUser, makeDicom, MemoryStorage, PNG_BYTES, resetDatabase } from "../helpers";

const sms: SmsSender = { async sendVerificationCode() {}, async sendMessage() {} };

/** Invites someone and accepts at once; returns their staff record. */
async function makeStaff(role: "admin" | "case_manager" | "specialist", email: string, extra: { expertId?: string; specialty?: string } = {}) {
  const { token } = await inviteStaff(db, { email, name: `${role} person`, role, specialty: role === "specialist" ? "Radiology" : undefined, ...extra });
  await acceptInvitation(db, { token, password: "correct horse battery" });
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  return (await getStaffMember(db, row!.id))!;
}

describe("staff accounts", () => {
  beforeEach(resetDatabase);

  it("invites someone, who sets a password and becomes staff", async () => {
    const { token } = await inviteStaff(db, { email: " Case.Manager@Example.com ", name: "Dilnoza K", role: "case_manager" });
    expect(await findOpenInvitation(db, token)).toMatchObject({ email: "case.manager@example.com", role: "case_manager" });
    expect(await findOpenInvitation(db, "wrong")).toBeNull();
    await expect(acceptInvitation(db, { token, password: "short" })).rejects.toThrow("at least 10");
    expect(await acceptInvitation(db, { token, password: "a long enough password" })).toEqual({ email: "case.manager@example.com", role: "case_manager" });

    const [created] = await db.select().from(user).where(eq(user.email, "case.manager@example.com"));
    expect(created).toMatchObject({ name: "Dilnoza K", emailVerified: true, phoneNumber: null });
    const [credential] = await db.select().from(account).where(eq(account.userId, created!.id));
    expect(credential!.providerId).toBe("credential");
    expect(await verifyPassword({ hash: credential!.password!, password: "a long enough password" })).toBe(true);
    expect(await getStaffMember(db, created!.id)).toMatchObject({ role: "case_manager", expertId: null, name: "Dilnoza K" });

    // The link works once.
    expect(await findOpenInvitation(db, token)).toBeNull();
    await expect(acceptInvitation(db, { token, password: "a long enough password" })).rejects.toThrow("expired or was already used");
    await expect(inviteStaff(db, { email: "case.manager@example.com", name: "Again", role: "admin" })).rejects.toThrow("already has an account");
  });

  it("refuses a second open invitation, an expired one and a cancelled one", async () => {
    const first = await inviteStaff(db, { email: "a@example.com", name: "A", role: "admin" });
    await expect(inviteStaff(db, { email: "a@example.com", name: "A", role: "admin" })).rejects.toThrow("open invitation");
    await revokeInvitation(db, first.id);
    await expect(acceptInvitation(db, { token: first.token, password: "a long enough password" })).rejects.toThrow(DomainError);
    const second = await inviteStaff(db, { email: "a@example.com", name: "A", role: "admin" });
    await db.update(staffInvitation).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(staffInvitation.id, second.id));
    expect(await findOpenInvitation(db, second.token)).toBeNull();
    await expect(inviteStaff(db, { email: "not-an-email", name: "A", role: "admin" })).rejects.toThrow("valid email");
  });

  it("creates or links the specialist profile cases are assigned to", async () => {
    await expect(inviteStaff(db, { email: "s@example.com", name: "Dr S", role: "specialist" })).rejects.toThrow("specialty");
    const created = await makeStaff("specialist", "s@example.com", { specialty: "Neuroradiology" });
    expect(created.expertId).not.toBeNull();
    const existing = await addExpert(db, { name: "Dr Old", specialty: "Cardiology" });
    const linked = await makeStaff("specialist", "old@example.com", { expertId: existing });
    expect(linked.expertId).toBe(existing);
    await expect(inviteStaff(db, { email: "x@example.com", name: "X", role: "specialist", expertId: existing })).rejects.toThrow("already has an account");
  });

  it("deactivates staff, signing them out, but never the last admin or yourself", async () => {
    const admin = await makeStaff("admin", "admin@example.com");
    const manager = await makeStaff("case_manager", "cm@example.com");
    await db.insert(session).values({ id: "s1", token: "t1", userId: manager.userId, expiresAt: new Date(Date.now() + 60_000) });
    await expect(setStaffActive(db, { userId: admin.userId, active: false, by: admin.userId })).rejects.toThrow("your own");
    await setStaffActive(db, { userId: manager.userId, active: false, by: admin.userId });
    expect(await getStaffMember(db, manager.userId)).toBeNull();
    expect(await db.select().from(session).where(eq(session.userId, manager.userId))).toEqual([]);
    const other = await makeStaff("admin", "admin2@example.com");
    await setStaffActive(db, { userId: other.userId, active: false, by: admin.userId });
    await setStaffActive(db, { userId: manager.userId, active: true, by: admin.userId });
    expect((await listStaff(db)).map((s) => [s.email, s.active])).toEqual([
      ["admin@example.com", true],
      ["cm@example.com", true],
      ["admin2@example.com", false],
    ]);
    const solo = await makeStaff("case_manager", "cm2@example.com");
    await expect(setStaffActive(db, { userId: admin.userId, active: false, by: solo.userId })).rejects.toThrow("at least one active admin");
  });
});

describe("specialists and access to cases", () => {
  let patientId: string;
  let requestId: string;
  let storage: MemoryStorage;
  let specialist: StaffContext;
  let other: StaffContext;
  let manager: StaffContext;

  beforeEach(async () => {
    await resetDatabase();
    storage = new MemoryStorage();
    patientId = await createUser();
    requestId = await createRequest(db, patientId);
    for (const [sop, instance] of [["1.3", 3], ["1.1", 1], ["1.2", 2]] as const) {
      await addScanFile(db, storage, { patientId, requestId, bytes: makeDicom({ studyUid: "9", sopUid: sop, instanceNumber: instance, image: { rows: 32, cols: 32 } }) });
    }
    await confirmRequestFiles(db, patientId, requestId);
    await saveRequestQuestions(db, patientId, requestId, { reason: "Headaches", questions: [] });
    await submitRequest(db, patientId, requestId);
    specialist = await makeStaff("specialist", "spec@example.com");
    other = await makeStaff("specialist", "other@example.com");
    manager = await makeStaff("case_manager", "cm@example.com");
  });

  async function chooseAndPay() {
    const invoiceId = await chooseSpecialists(db, sms, {
      requestId,
      amountCents: 10000,
      specialists: [{ expertId: specialist.expertId!, kind: "radiology", label: "Radiologist" }],
    });
    await payInvoice(db, new TestPaymentProvider(), { patientId, invoiceId, method: "apple_pay", card: null, receiptEmail: "a@b.co" });
  }

  it("lets case managers open any submitted request, and specialists only theirs once the review starts", async () => {
    expect(await canStaffOpenRequest(db, manager, requestId)).toBe(true);
    expect(await canStaffOpenRequest(db, specialist, requestId)).toBe(false);
    await chooseAndPay();
    expect(await canStaffOpenRequest(db, specialist, requestId)).toBe(false);
    expect((await listMyAssignments(db, specialist.expertId!)).upcoming).toHaveLength(1);
    await startReview(db, { caseId: requestId });
    expect(await canStaffOpenRequest(db, specialist, requestId)).toBe(true);
    expect(await canStaffOpenRequest(db, other, requestId)).toBe(false);
    const [assignment] = (await listMyAssignments(db, specialist.expertId!)).toAccept;
    await expect(getMyAssignment(db, other, assignment!.id)).rejects.toThrow(NotFoundError);
    await declineAssignment(db, { assignmentId: assignment!.id, reason: "Away", by: "specialist" });
    expect(await canStaffOpenRequest(db, specialist, requestId)).toBe(false);
  });

  it("orders a series' slices by instance number for the viewer", async () => {
    const [scan] = (await getMyAssignmentScans());
    const frames = await listScanFrames(db, requestId, scan!);
    expect(frames!.frames).toHaveLength(3);
    const instances = await db.query.requestScanFile.findMany({ columns: { id: true, instanceNumber: true } });
    const byId = new Map(instances.map((i) => [i.id, i.instanceNumber]));
    expect(frames!.frames.map((f) => byId.get(f.id))).toEqual([1, 2, 3]);
    expect(await listScanFrames(db, await createRequest(db, patientId), scan!)).toBeNull();
  });

  async function getMyAssignmentScans() {
    const rows = await db.query.requestScan.findMany({ columns: { id: true } });
    return rows.map((r) => r.id);
  }

  it("takes a specialist's opinion from accepting through a draft with images to submitting", async () => {
    await chooseAndPay();
    await startReview(db, { caseId: requestId });
    const [assignment] = (await listMyAssignments(db, specialist.expertId!)).toAccept;
    const id = assignment!.id;
    await expect(saveOpinionDraft(db, { assignmentId: id, summary: "x", notes: "" })).rejects.toThrow("Accept the case first");
    await startAssignment(db, id, "specialist");
    await saveOpinionDraft(db, { assignmentId: id, summary: "Draft findings", notes: "" });
    const png = new Uint8Array([...PNG_BYTES, 1, 2, 3]);
    await expect(addOpinionImage(db, storage, { assignmentId: id, title: "", findings: "", bytes: png, mimeType: "image/png" })).rejects.toThrow("title");
    await expect(addOpinionImage(db, storage, { assignmentId: id, title: "A", findings: "", bytes: png, mimeType: "image/gif" })).rejects.toThrow("PNG or JPEG");
    await expect(addOpinionImage(db, storage, { assignmentId: id, title: "A", findings: "", bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png" })).rejects.toThrow("PNG or JPEG");
    const keep = await addOpinionImage(db, storage, { assignmentId: id, title: "Axial, slice 2", findings: "Small lesion", bytes: png, mimeType: "image/png" });
    const drop = await addOpinionImage(db, storage, { assignmentId: id, title: "Wrong one", findings: "", bytes: png, mimeType: "image/png" });
    await removeOpinionImage(db, storage, { assignmentId: id, imageId: drop });
    expect(storage.files.size).toBeGreaterThan(0);

    const mine = await getMyAssignment(db, specialist, id);
    expect(mine).toMatchObject({ status: "reviewing", summary: "Draft findings", reason: "Headaches" });
    expect(mine.images.map((i) => i.id)).toEqual([keep]);

    await submitOpinion(db, storage, { assignmentId: id, summary: "Final findings", notes: "", by: "specialist" });
    const [opinion] = await listCaseOpinions(db, requestId);
    expect(opinion).toMatchObject({ summary: "Final findings", status: "submitted" });
    expect(opinion!.images.map((i) => i.title)).toEqual(["Axial, slice 2"]);
    await expect(addOpinionImage(db, storage, { assignmentId: id, title: "Late", findings: "", bytes: png, mimeType: "image/png" })).rejects.toThrow(DomainError);
  });

  it("records who opened a case", async () => {
    await logAccess(db, manager, { action: "case.view", requestId });
    await logAccess(db, manager, { action: "report.view", requestId, resourceId: "r1" });
    const entries = await listAccessLog(db, { requestId });
    expect(entries.map((e) => [e.userName, e.role, e.action, e.caseNumber])).toEqual([
      ["case_manager person", "case_manager", "report.view", 12341],
      ["case_manager person", "case_manager", "case.view", 12341],
    ]);
    expect(await listAccessLog(db, { requestId: "00000000-0000-4000-8000-000000000000" })).toEqual([]);
  });
});
