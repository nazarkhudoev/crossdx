import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, isNull, max } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db";
import { assignmentImage, caseAssignment, caseTable, expert, expertQuestion, invoice, medicalRequest, payment } from "@/lib/db/schema";
import {
  canTransitionCase,
  canTransitionRequest,
  type CaseStatus,
  MAX_CASE_FEE_CENTS,
  MAX_CASE_SPECIALISTS,
  opinionProgress,
  REFUNDABLE_CASE_STATUSES,
  STATUS_LABELS,
} from "@/lib/domain/cases";
import { formatMoney } from "@/lib/format";
import type { PaymentProvider } from "@/lib/payments";
import type { SmsSender } from "@/lib/sms";
import type { FileStorage } from "@/lib/storage";
import { recordActivity } from "./activity";
import { type CaseActor, recordCaseEvent } from "./case-events";
import { DomainError, NotFoundError } from "./errors";
import { createInvoice } from "./invoices";
import { addNotification, markRequestNotificationsRead, textPatient } from "./notifications";

/*
 * The life of a case after the CrossDx team has chosen its specialists. Every
 * status change goes through moveCase, which checks the transition and writes
 * the case's history in the same transaction.
 */

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

type CaseRow = typeof caseTable.$inferSelect;
type LockedCase = CaseRow & { number: number };
type By = { actor: CaseActor; actorId?: string | null };

/** Statuses in which the specialists can still be changed or ask the patient questions. */
const OPEN_CASE_STATUSES: readonly CaseStatus[] = ["pending_payment", "paid", "preparing_review", "under_review"];
const ACTIVE_REVIEW_STATUSES: readonly CaseStatus[] = ["preparing_review", "under_review", "report_preparation"];

async function lockCase(tx: DbExecutor, caseId: string): Promise<LockedCase> {
  if (!isUuid(caseId)) throw new NotFoundError("Case");
  const [row] = await tx
    .select({ case: caseTable, number: medicalRequest.number })
    .from(caseTable)
    .innerJoin(medicalRequest, eq(medicalRequest.id, caseTable.id))
    .where(eq(caseTable.id, caseId))
    .for("update", { of: caseTable })
    .limit(1);
  if (!row) throw new NotFoundError("Case");
  return { ...row.case, number: row.number };
}

const statusName = (status: CaseStatus) => STATUS_LABELS[status].badge.toLowerCase();

async function moveCase(
  tx: DbExecutor,
  current: LockedCase,
  to: CaseStatus,
  by: By,
  options: { type?: string; note?: string | null; set?: Partial<typeof caseTable.$inferInsert> } = {},
): Promise<void> {
  if (!canTransitionCase(current.status, to)) {
    throw new DomainError(`A case that is ${statusName(current.status)} cannot become ${statusName(to)}`);
  }
  await tx
    .update(caseTable)
    .set({ status: to, updatedAt: new Date(), ...options.set })
    .where(eq(caseTable.id, current.id));
  await recordCaseEvent(tx, {
    requestId: current.id,
    type: options.type ?? `case.${to}`,
    from: current.status,
    to,
    actor: by.actor,
    actorId: by.actorId,
    note: options.note,
  });
  current.status = to;
}

/* ---------------- The team chooses specialists: the case is created ---------------- */

export type SpecialistChoice = { expertId: string; kind: "radiology" | "clinical"; label: string };

function cleanChoices(specialists: SpecialistChoice[]) {
  const choices = specialists.map((s) => ({ ...s, label: s.label.trim() }));
  if (choices.length === 0) throw new DomainError("Choose at least one specialist");
  if (choices.length > MAX_CASE_SPECIALISTS) throw new DomainError(`Choose up to ${MAX_CASE_SPECIALISTS} specialists`);
  if (new Set(choices.map((c) => c.expertId)).size !== choices.length) throw new DomainError("Each specialist can be chosen once");
  if (choices.some((c) => !c.label)) throw new DomainError("Give each specialist a role, e.g. Radiologist");
  if (choices.some((c) => c.label.length > 60)) throw new DomainError("Keep each role under 60 characters");
  if (choices.some((c) => !isUuid(c.expertId))) throw new DomainError("Choose specialists from the list");
  return choices;
}

async function checkExpertsExist(tx: DbExecutor, ids: string[]) {
  const [found] = await tx.select({ value: count() }).from(expert).where(inArray(expert.id, ids));
  if ((found?.value ?? 0) !== ids.length) throw new DomainError("Choose specialists from the list");
}

/**
 * The team's decision on a submitted request: creates the case (waiting for payment),
 * its specialist assignments and the invoice, and tells the patient.
 */
export async function chooseSpecialists(
  db: Database,
  sms: SmsSender,
  input: { requestId: string; specialists: SpecialistChoice[]; amountCents: number; actorId?: string | null },
): Promise<string> {
  if (!isUuid(input.requestId)) throw new NotFoundError("Request");
  const choices = cleanChoices(input.specialists);
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0 || input.amountCents > MAX_CASE_FEE_CENTS) {
    throw new DomainError(`The fee must be between ${formatMoney(1, "USD")} and ${formatMoney(MAX_CASE_FEE_CENTS, "USD")}`);
  }
  const by: By = { actor: "team", actorId: input.actorId };

  const result = await db.transaction(async (tx) => {
    const [request] = await tx.select().from(medicalRequest).where(eq(medicalRequest.id, input.requestId)).for("update").limit(1);
    if (!request) throw new NotFoundError("Request");
    if (!canTransitionRequest(request.status, "case_created")) {
      throw new DomainError(request.status === "case_created" ? "Specialists have already been chosen for this request" : "This request can't be given specialists");
    }
    await checkExpertsExist(tx, choices.map((c) => c.expertId));

    await tx.update(medicalRequest).set({ status: "case_created", updatedAt: new Date() }).where(eq(medicalRequest.id, request.id));
    await recordCaseEvent(tx, { requestId: request.id, type: "request.case_created", from: request.status, to: "case_created", ...by });
    await tx.insert(caseTable).values({ id: request.id, patientId: request.patientId });
    await recordCaseEvent(tx, {
      requestId: request.id,
      type: "case.created",
      to: "pending_payment",
      ...by,
      note: choices.map((c) => c.label).join(", "),
    });
    await tx.insert(caseAssignment).values(choices.map((c, position) => ({ caseId: request.id, position, ...c })));
    const invoiceId = await createInvoice(tx, {
      patientId: request.patientId,
      caseId: request.id,
      title: "Diagnostic services",
      description: `Second opinion · Case #${request.number} · ${choices.map((c) => c.label).join(", ")}`,
      serviceAmountCents: input.amountCents,
    });
    const total = formatMoney(input.amountCents, "USD");
    await addNotification(tx, {
      patientId: request.patientId,
      requestId: request.id,
      title: `Your specialists for case #${request.number} are ready`,
      body: `Our team chose ${choices.length === 1 ? "a specialist" : `${choices.length} specialists`} for your case. Review them and pay ${total} to start the review.`,
      href: `/pay/${invoiceId}`,
      actionLabel: "Review and pay",
    });
    await recordActivity(tx, {
      patientId: request.patientId,
      type: "case.created",
      summary: `Specialists chosen for case #${request.number}`,
      metadata: { caseId: request.id, invoiceId },
    });
    return { invoiceId, patientId: request.patientId, number: request.number, total };
  });

  await textPatient(
    db,
    sms,
    result.patientId,
    `CrossDx: your specialists for case #${result.number} are ready. Sign in to review them and pay ${result.total} to start the review.`,
  );
  return result.invoiceId;
}

/* ---------------- Payment ---------------- */

/**
 * Called inside the payment's transaction: the case is paid, and preparing the
 * review starts straight away.
 */
export async function onCasePaid(tx: DbExecutor, caseId: string): Promise<void> {
  const current = await lockCase(tx, caseId);
  if (current.status !== "pending_payment") throw new DomainError("This case isn't waiting for payment");
  await moveCase(tx, current, "paid", { actor: "payment" }, { set: { paidAt: new Date() } });
  await moveCase(tx, current, "preparing_review", { actor: "system" });
  await markRequestNotificationsRead(tx, current.patientId, current.id);
  await recordActivity(tx, {
    patientId: current.patientId,
    type: "case.paid",
    summary: `Paid for case #${current.number}; we're preparing your review`,
    metadata: { caseId: current.id },
  });
}

/* ---------------- The review ---------------- */

/** Team: records and specialists are ready, the specialists can start. */
export async function startReview(db: Database, input: { caseId: string; actorId?: string | null }): Promise<void> {
  await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    const assignments = await tx.select({ status: caseAssignment.status }).from(caseAssignment).where(eq(caseAssignment.caseId, current.id));
    if (opinionProgress(assignments).total === 0) throw new DomainError("Add a specialist before starting the review");
    await moveCase(tx, current, "under_review", { actor: "team", actorId: input.actorId }, { set: { reviewStartedAt: new Date() } });
    await addNotification(tx, {
      patientId: current.patientId,
      requestId: current.id,
      title: `Your specialists have started reviewing case #${current.number}`,
      body: "You'll be notified when your final report is ready. A specialist may ask you a question in the meantime.",
      href: `/portal/cases/${current.id}`,
      actionLabel: "View case",
    });
    await recordActivity(tx, {
      patientId: current.patientId,
      type: "case.review_started",
      summary: `Specialists started reviewing case #${current.number}`,
      metadata: { caseId: current.id },
    });
  });
}

async function lockAssignment(tx: DbExecutor, assignmentId: string) {
  if (!isUuid(assignmentId)) throw new NotFoundError("Specialist");
  const [row] = await tx.select().from(caseAssignment).where(eq(caseAssignment.id, assignmentId)).limit(1);
  if (!row) throw new NotFoundError("Specialist");
  const current = await lockCase(tx, row.caseId);
  const [assignment] = await tx.select().from(caseAssignment).where(eq(caseAssignment.id, assignmentId)).for("update").limit(1);
  if (!assignment) throw new NotFoundError("Specialist");
  return { current, assignment };
}

/** Once every remaining specialist has submitted, the case moves on to report preparation. */
async function advanceIfAllOpinionsIn(tx: DbExecutor, current: LockedCase): Promise<void> {
  if (current.status !== "under_review") return;
  const assignments = await tx.select({ status: caseAssignment.status }).from(caseAssignment).where(eq(caseAssignment.caseId, current.id));
  if (opinionProgress(assignments).allIn) await moveCase(tx, current, "report_preparation", { actor: "system" });
}

/** A specialist accepts the case and starts work on their opinion. */
export async function startAssignment(db: Database, assignmentId: string, by: CaseActor = "system"): Promise<void> {
  await db.transaction(async (tx) => {
    const { current, assignment } = await lockAssignment(tx, assignmentId);
    if (current.status !== "under_review") throw new DomainError("The review hasn't started yet");
    if (assignment.status !== "assigned") return;
    await tx.update(caseAssignment).set({ status: "reviewing", startedAt: new Date() }).where(eq(caseAssignment.id, assignment.id));
    await recordCaseEvent(tx, { requestId: current.id, type: "assignment.reviewing", from: "assigned", to: "reviewing", actor: by, note: assignment.label });
  });
}

type OpinionImage = { title: string; findings: string; png?: Uint8Array };

/** A specialist's opinion. The last one in moves the case to report preparation. */
export async function submitOpinion(
  db: Database,
  storage: FileStorage,
  input: { assignmentId: string; summary: string; notes: string; images?: OpinionImage[]; by?: CaseActor },
): Promise<void> {
  if (!input.summary.trim()) throw new DomainError("Write the opinion first");
  const saved: string[] = [];
  const replaced: string[] = [];
  try {
    await db.transaction(async (tx) => {
      const { current, assignment } = await lockAssignment(tx, input.assignmentId);
      if (current.status !== "under_review") throw new DomainError("Opinions can only be submitted while the case is under review");
      if (assignment.status === "submitted" || assignment.status === "declined") {
        throw new DomainError(`This specialist's assignment is already ${assignment.status}`);
      }
      const images = [];
      for (const [position, image] of (input.images ?? []).entries()) {
        let storageKey: string | null = null;
        if (image.png) {
          storageKey = `${current.patientId}/opinions/${assignment.id}/${randomUUID()}.png`;
          await storage.save(storageKey, image.png);
          saved.push(storageKey);
        }
        images.push({ assignmentId: assignment.id, position, title: image.title, findings: image.findings, storageKey, mimeType: image.png ? "image/png" : null });
      }
      // Images given here replace any added to the draft; otherwise the draft's images are kept.
      if (input.images) {
        const old = await tx.select({ key: assignmentImage.storageKey }).from(assignmentImage).where(eq(assignmentImage.assignmentId, assignment.id));
        await tx.delete(assignmentImage).where(eq(assignmentImage.assignmentId, assignment.id));
        replaced.push(...old.map((o) => o.key).filter((k): k is string => Boolean(k)));
      }
      if (images.length > 0) await tx.insert(assignmentImage).values(images);
      await tx
        .update(caseAssignment)
        .set({
          status: "submitted",
          summary: input.summary.trim(),
          notes: input.notes.trim() || null,
          submittedAt: new Date(),
          startedAt: assignment.startedAt ?? new Date(),
        })
        .where(eq(caseAssignment.id, assignment.id));
      await recordCaseEvent(tx, { requestId: current.id, type: "assignment.submitted", from: assignment.status, to: "submitted", actor: input.by ?? "system", note: assignment.label });
      await advanceIfAllOpinionsIn(tx, current);
    });
  } catch (error) {
    await Promise.allSettled(saved.map((key) => storage.delete(key)));
    throw error;
  }
  await Promise.allSettled(replaced.map((key) => storage.delete(key)));
}

/* ---------------- A specialist's draft opinion ---------------- */

export const MAX_OPINION_LENGTH = 20_000;
export const MAX_OPINION_IMAGES = 12;
export const MAX_OPINION_IMAGE_BYTES = 10 * 1024 * 1024;
const OPINION_IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };

async function lockDraftAssignment(tx: DbExecutor, assignmentId: string) {
  const locked = await lockAssignment(tx, assignmentId);
  if (locked.current.status !== "under_review") throw new DomainError("The opinion can only be changed while the case is under review");
  if (locked.assignment.status !== "reviewing") {
    throw new DomainError(locked.assignment.status === "assigned" ? "Accept the case first" : `This opinion is already ${locked.assignment.status}`);
  }
  return locked;
}

/** Saves the opinion's text without submitting it. */
export async function saveOpinionDraft(db: Database, input: { assignmentId: string; summary: string; notes: string }): Promise<void> {
  if (input.summary.length > MAX_OPINION_LENGTH || input.notes.length > MAX_OPINION_LENGTH) throw new DomainError("The opinion is too long");
  await db.transaction(async (tx) => {
    const { assignment } = await lockDraftAssignment(tx, input.assignmentId);
    await tx
      .update(caseAssignment)
      .set({ summary: input.summary.trim() || null, notes: input.notes.trim() || null })
      .where(eq(caseAssignment.id, assignment.id));
  });
}

/** Adds an image (an annotated capture from the viewer, or an uploaded picture) to the draft. */
export async function addOpinionImage(
  db: Database,
  storage: FileStorage,
  input: { assignmentId: string; title: string; findings: string; bytes: Uint8Array; mimeType: string },
): Promise<string> {
  const title = input.title.trim();
  if (!title) throw new DomainError("Give the image a title");
  if (title.length > 120) throw new DomainError("Keep the title under 120 characters");
  if (input.findings.length > 5000) throw new DomainError("Keep the findings under 5,000 characters");
  const extension = OPINION_IMAGE_TYPES[input.mimeType];
  if (!extension) throw new DomainError("Images must be PNG or JPEG");
  if (input.bytes.length === 0 || input.bytes.length > MAX_OPINION_IMAGE_BYTES) throw new DomainError("Images must be under 10 MB");
  const looksRight =
    extension === "png"
      ? input.bytes[0] === 0x89 && input.bytes[1] === 0x50 && input.bytes[2] === 0x4e && input.bytes[3] === 0x47
      : input.bytes[0] === 0xff && input.bytes[1] === 0xd8;
  if (!looksRight) throw new DomainError("Images must be PNG or JPEG");

  let key: string | null = null;
  try {
    return await db.transaction(async (tx) => {
      const { current, assignment } = await lockDraftAssignment(tx, input.assignmentId);
      const existing = await tx.select({ position: assignmentImage.position }).from(assignmentImage).where(eq(assignmentImage.assignmentId, assignment.id));
      if (existing.length >= MAX_OPINION_IMAGES) throw new DomainError(`An opinion can have up to ${MAX_OPINION_IMAGES} images`);
      key = `${current.patientId}/opinions/${assignment.id}/${randomUUID()}.${extension}`;
      await storage.save(key, input.bytes);
      const [created] = await tx
        .insert(assignmentImage)
        .values({
          assignmentId: assignment.id,
          position: Math.max(-1, ...existing.map((e) => e.position)) + 1,
          title,
          findings: input.findings.trim() || null,
          storageKey: key,
          mimeType: input.mimeType,
        })
        .returning({ id: assignmentImage.id });
      return created!.id;
    });
  } catch (error) {
    if (key) await storage.delete(key).catch(() => undefined);
    throw error;
  }
}

export async function removeOpinionImage(db: Database, storage: FileStorage, input: { assignmentId: string; imageId: string }): Promise<void> {
  if (!isUuid(input.imageId)) throw new NotFoundError("Image");
  const key = await db.transaction(async (tx) => {
    const { assignment } = await lockDraftAssignment(tx, input.assignmentId);
    const [removed] = await tx
      .delete(assignmentImage)
      .where(and(eq(assignmentImage.id, input.imageId), eq(assignmentImage.assignmentId, assignment.id)))
      .returning({ key: assignmentImage.storageKey });
    if (!removed) throw new NotFoundError("Image");
    return removed.key;
  });
  if (key) await storage.delete(key).catch(() => undefined);
}

/** Team: a specialist can't take part. If everyone else is done, the case moves on. */
export async function declineAssignment(
  db: Database,
  input: { assignmentId: string; reason: string; actorId?: string | null; by?: "team" | "specialist" },
): Promise<void> {
  const reason = input.reason.trim();
  if (!reason) throw new DomainError("Give a reason");
  await db.transaction(async (tx) => {
    const { current, assignment } = await lockAssignment(tx, input.assignmentId);
    if (!OPEN_CASE_STATUSES.includes(current.status)) throw new DomainError("Specialists can no longer be changed on this case");
    if (assignment.status === "submitted" || assignment.status === "declined") {
      throw new DomainError(`This specialist's assignment is already ${assignment.status}`);
    }
    await tx.update(caseAssignment).set({ status: "declined", declinedAt: new Date() }).where(eq(caseAssignment.id, assignment.id));
    await recordCaseEvent(tx, { requestId: current.id, type: "assignment.declined", from: assignment.status, to: "declined", actor: input.by ?? "team", actorId: input.actorId, note: `${assignment.label}: ${reason}` });
    await advanceIfAllOpinionsIn(tx, current);
  });
}

/** Team: adds a specialist to a case that isn't yet past the review. */
export async function addAssignment(
  db: Database,
  input: { caseId: string; specialist: SpecialistChoice; actorId?: string | null },
): Promise<void> {
  const [choice] = cleanChoices([input.specialist]);
  if (!choice) return;
  await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    if (!OPEN_CASE_STATUSES.includes(current.status)) throw new DomainError("Specialists can no longer be changed on this case");
    await checkExpertsExist(tx, [choice.expertId]);
    const existing = await tx.select().from(caseAssignment).where(eq(caseAssignment.caseId, current.id));
    if (existing.some((a) => a.expertId === choice.expertId)) throw new DomainError("This specialist is already on the case");
    if (opinionProgress(existing).total >= MAX_CASE_SPECIALISTS) throw new DomainError(`A case can have up to ${MAX_CASE_SPECIALISTS} specialists`);
    const [last] = await tx.select({ value: max(caseAssignment.position) }).from(caseAssignment).where(eq(caseAssignment.caseId, current.id));
    await tx.insert(caseAssignment).values({ caseId: current.id, position: (last?.value ?? -1) + 1, ...choice });
    await recordCaseEvent(tx, { requestId: current.id, type: "assignment.added", to: "assigned", actor: "team", actorId: input.actorId, note: choice.label });
  });
}

/* ---------------- The final report ---------------- */

export const MAX_FINAL_REPORT_LENGTH = 20_000;

/** Team: saves the consolidated report as a draft. The patient sees it only once it's published. */
export async function saveFinalReport(db: Database, input: { caseId: string; text: string }): Promise<void> {
  if (input.text.length > MAX_FINAL_REPORT_LENGTH) throw new DomainError("The report is too long");
  await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    if (!ACTIVE_REVIEW_STATUSES.includes(current.status)) throw new DomainError("The final report can't be changed now");
    await tx.update(caseTable).set({ finalReport: input.text.trim() || null, updatedAt: new Date() }).where(eq(caseTable.id, current.id));
  });
}

/** Team: delivers the final report, which completes the case. */
export async function publishFinalReport(db: Database, sms: SmsSender, input: { caseId: string; actorId?: string | null }): Promise<void> {
  const done = await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    if (current.status !== "report_preparation") throw new DomainError("The report can be delivered once all opinions are in");
    if (!current.finalReport?.trim()) throw new DomainError("Write the final report first");
    await moveCase(tx, current, "completed", { actor: "team", actorId: input.actorId }, { set: { completedAt: new Date() } });
    await addNotification(tx, {
      patientId: current.patientId,
      requestId: current.id,
      title: `Your final report for case #${current.number} is ready`,
      body: "Read the CrossDx report and each specialist's opinion.",
      href: `/portal/cases/${current.id}?tab=report`,
      actionLabel: "Read report",
    });
    await recordActivity(tx, {
      patientId: current.patientId,
      type: "case.completed",
      summary: `Final report delivered for case #${current.number}`,
      metadata: { caseId: current.id },
    });
    return current;
  });
  await textPatient(db, sms, done.patientId, `CrossDx: your final report for case #${done.number} is ready. Sign in to read it.`);
}

/* ---------------- Cancelling and refunds ---------------- */

const cleanReason = (reason: string) => {
  const text = reason.trim();
  if (!text) throw new DomainError("Give a reason; the patient will see it");
  if (text.length > 500) throw new DomainError("Keep the reason under 500 characters");
  return text;
};

/** Team: cancels a request before specialists are chosen. */
export async function cancelRequest(db: Database, sms: SmsSender, input: { requestId: string; reason: string; actorId?: string | null }): Promise<void> {
  const reason = cleanReason(input.reason);
  if (!isUuid(input.requestId)) throw new NotFoundError("Request");
  const done = await db.transaction(async (tx) => {
    const [request] = await tx.select().from(medicalRequest).where(eq(medicalRequest.id, input.requestId)).for("update").limit(1);
    if (!request) throw new NotFoundError("Request");
    if (!canTransitionRequest(request.status, "cancelled")) throw new DomainError("Only a submitted request can be cancelled; cancel its case instead");
    await tx
      .update(medicalRequest)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: reason, updatedAt: new Date() })
      .where(eq(medicalRequest.id, request.id));
    await recordCaseEvent(tx, { requestId: request.id, type: "request.cancelled", from: request.status, to: "cancelled", actor: "team", actorId: input.actorId, note: reason });
    await addNotification(tx, {
      patientId: request.patientId,
      requestId: request.id,
      title: `Your request #${request.number} was cancelled`,
      body: reason,
      href: `/portal/cases/${request.id}`,
      actionLabel: "View",
    });
    await recordActivity(tx, { patientId: request.patientId, type: "request.cancelled", summary: `Case #${request.number} was cancelled`, metadata: { requestId: request.id } });
    return request;
  });
  await textPatient(db, sms, done.patientId, `CrossDx: your request #${done.number} was cancelled. Sign in for details.`);
}

/**
 * Team: cancels a case. Before payment the invoice is cancelled; after payment
 * (and before completion) the payment is refunded and the case becomes refunded.
 */
export async function cancelCase(
  db: Database,
  sms: SmsSender,
  provider: PaymentProvider,
  input: { caseId: string; reason: string; actorId?: string | null },
): Promise<"cancelled" | "refunded"> {
  const reason = cleanReason(input.reason);
  if (!isUuid(input.caseId)) throw new NotFoundError("Case");
  const [snapshot] = await db.select().from(caseTable).where(eq(caseTable.id, input.caseId)).limit(1);
  if (!snapshot) throw new NotFoundError("Case");
  const by: By = { actor: "team", actorId: input.actorId };

  if (snapshot.status === "pending_payment") {
    const done = await db.transaction(async (tx) => {
      const current = await lockCase(tx, input.caseId);
      await tx
        .update(invoice)
        .set({ status: "void" })
        .where(and(eq(invoice.caseId, current.id), eq(invoice.status, "open")));
      await moveCase(tx, current, "cancelled", by, { note: reason, set: { cancelledAt: new Date(), cancelReason: reason } });
      await markRequestNotificationsRead(tx, current.patientId, current.id);
      await addNotification(tx, {
        patientId: current.patientId,
        requestId: current.id,
        title: `Case #${current.number} was cancelled`,
        body: `${reason} Nothing was charged.`,
        href: `/portal/cases/${current.id}`,
      });
      await recordActivity(tx, { patientId: current.patientId, type: "case.cancelled", summary: `Case #${current.number} was cancelled`, metadata: { caseId: current.id } });
      return current;
    });
    await textPatient(db, sms, done.patientId, `CrossDx: case #${done.number} was cancelled. Nothing was charged. Sign in for details.`);
    return "cancelled";
  }

  if (!(REFUNDABLE_CASE_STATUSES as readonly CaseStatus[]).includes(snapshot.status)) {
    throw new DomainError(`A case that is ${statusName(snapshot.status)} can't be cancelled`);
  }

  // Refund first, outside the transaction: the provider call can be slow, and the
  // idempotency key makes a retry safe if recording the refund fails afterwards.
  const [paid] = await db
    .select({ payment, invoiceId: invoice.id })
    .from(payment)
    .innerJoin(invoice, eq(invoice.id, payment.invoiceId))
    .where(and(eq(invoice.caseId, snapshot.id), eq(invoice.status, "paid"), eq(payment.status, "succeeded"), isNull(payment.refundedAt)))
    .limit(1);
  if (!paid?.payment.providerReference) throw new DomainError("No payment was found to refund for this case");
  const refund = await provider.refund({
    idempotencyKey: `refund:${paid.payment.id}`,
    chargeReference: paid.payment.providerReference,
    amountCents: paid.payment.amountCents,
    currency: paid.payment.currency,
  });
  if (!refund.ok) throw new DomainError(`The refund failed: ${refund.message}`);

  const done = await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    await tx.update(payment).set({ refundedAt: new Date(), refundReference: refund.reference }).where(eq(payment.id, paid.payment.id));
    await tx.update(invoice).set({ status: "refunded", refundedAt: new Date() }).where(eq(invoice.id, paid.invoiceId));
    await moveCase(tx, current, "refunded", by, { note: reason, set: { cancelledAt: new Date(), cancelReason: reason } });
    const amount = formatMoney(paid.payment.amountCents, paid.payment.currency);
    await addNotification(tx, {
      patientId: current.patientId,
      requestId: current.id,
      title: `Case #${current.number} was cancelled and refunded`,
      body: `${reason} We refunded ${amount} to your original payment method.`,
      href: `/portal/cases/${current.id}`,
    });
    await recordActivity(tx, {
      patientId: current.patientId,
      type: "case.refunded",
      summary: `Case #${current.number} was cancelled; ${amount} refunded`,
      metadata: { caseId: current.id, paymentId: paid.payment.id },
    });
    return { ...current, amount };
  });
  await textPatient(db, sms, done.patientId, `CrossDx: case #${done.number} was cancelled and ${done.amount} refunded. Sign in for details.`);
  return "refunded";
}

/* ---------------- Questions between specialists and the patient ---------------- */

/** A specialist on the case asks the patient something. */
export async function askPatient(db: Database, input: { caseId: string; expertId: string; question: string }): Promise<void> {
  const question = input.question.trim();
  if (!question) throw new DomainError("Write the question first");
  await db.transaction(async (tx) => {
    const current = await lockCase(tx, input.caseId);
    if (!ACTIVE_REVIEW_STATUSES.includes(current.status)) throw new DomainError("Questions can only be asked while the case is being reviewed");
    const [onCase] = await tx
      .select({ id: caseAssignment.id })
      .from(caseAssignment)
      .where(and(eq(caseAssignment.caseId, current.id), eq(caseAssignment.expertId, input.expertId)))
      .limit(1);
    if (!onCase) throw new DomainError("Only a specialist on this case can ask the patient");
    await tx.insert(expertQuestion).values({ caseId: current.id, expertId: input.expertId, question });
    await addNotification(tx, {
      patientId: current.patientId,
      requestId: current.id,
      title: `A specialist has a question about case #${current.number}`,
      body: question,
      href: `/portal/cases/${current.id}?tab=questions`,
      actionLabel: "Answer",
    });
  });
}

/** The patient answers a question a specialist asked about their case. */
export async function answerExpertQuestion(db: Database, patientId: string, questionId: string, answer: string): Promise<void> {
  const text = answer.trim();
  if (!text) throw new DomainError("Write an answer first");
  if (text.length > 5000) throw new DomainError("Keep your answer under 5,000 characters");
  if (!isUuid(questionId)) throw new NotFoundError("Question");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: expertQuestion.id, caseId: expertQuestion.caseId, status: caseTable.status, number: medicalRequest.number })
      .from(expertQuestion)
      .innerJoin(caseTable, eq(caseTable.id, expertQuestion.caseId))
      .innerJoin(medicalRequest, eq(medicalRequest.id, caseTable.id))
      .where(and(eq(expertQuestion.id, questionId), eq(caseTable.patientId, patientId)))
      .limit(1);
    if (!row) throw new NotFoundError("Question");
    if (row.status === "cancelled" || row.status === "refunded") throw new DomainError("This case was cancelled");
    await tx.update(expertQuestion).set({ answer: text, answeredAt: new Date() }).where(eq(expertQuestion.id, questionId));
    await recordActivity(tx, {
      patientId,
      type: "case.answered",
      summary: `Answered a specialist's question on case #${row.number}`,
      metadata: { caseId: row.caseId },
    });
  });
}
