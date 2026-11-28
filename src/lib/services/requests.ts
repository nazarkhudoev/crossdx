import { randomUUID } from "node:crypto";
import { and, count, eq, isNull, sql, sum } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db";
import { medicalRecord, medicalRequest, requestQuestion, requestRecord, requestScan, requestScanFile } from "@/lib/db/schema";
import { MAX_CASE_QUESTIONS } from "@/lib/domain/cases";
import { isDicom, MAX_DICOM_FILE_BYTES, readDicomSummary, renderDicomThumbnail } from "@/lib/files/dicom";
import type { FileStorage } from "@/lib/storage";
import { type DocumentSummarizer, trySummarize } from "@/lib/summaries";
import { recordActivity } from "./activity";
import { recordCaseEvent } from "./case-events";
import { DomainError, NotFoundError } from "./errors";
import { deleteRecord, type UploadFile, uploadRecords } from "./records";

/** All scan files of one request together may not exceed this. */
export const MAX_REQUEST_SCAN_BYTES = 4 * 1024 * 1024 * 1024;

type RequestRow = typeof medicalRequest.$inferSelect;

/** Loads a request the patient owns and locks it; only drafts can be changed by the patient. */
async function lockDraft(tx: DbExecutor, patientId: string, requestId: string): Promise<RequestRow> {
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) throw new NotFoundError("Case");
  const [row] = await tx
    .select()
    .from(medicalRequest)
    .where(and(eq(medicalRequest.id, requestId), eq(medicalRequest.patientId, patientId)))
    .for("update")
    .limit(1);
  if (!row) throw new NotFoundError("Case");
  if (row.status !== "draft") throw new DomainError("This case has been submitted and can no longer be changed");
  return row;
}

/** Starts a new draft request, numbered from #12341 upwards (its case keeps the number). */
export async function createRequest(db: Database, patientId: string): Promise<string> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('crossdx_case_number'))`);
    const [row] = await tx.select({ max: sql<number | null>`max(${medicalRequest.number})` }).from(medicalRequest);
    const number = (row?.max ?? 12340) + 1;
    const [created] = await tx.insert(medicalRequest).values({ patientId, number }).returning({ id: medicalRequest.id });
    if (!created) throw new Error("Request was not created");
    await recordActivity(tx, { patientId, type: "request.created", summary: `Started case #${number}`, metadata: { requestId: created.id } });
    return created.id;
  });
}

export type ScanUploadResult = { status: "added" | "duplicate"; scanId: string };

/**
 * Adds one DICOM file to a draft request. Files of the same series are grouped
 * into one scan, which gets a preview from the first readable image; a file
 * already uploaded is ignored.
 */
export async function addScanFile(
  db: Database,
  storage: FileStorage,
  input: { patientId: string; requestId: string; bytes: Uint8Array },
): Promise<ScanUploadResult> {
  if (input.bytes.length === 0) throw new DomainError("The file is empty");
  if (input.bytes.length > MAX_DICOM_FILE_BYTES) throw new DomainError("The file is larger than 200 MB");
  if (!isDicom(input.bytes)) throw new DomainError("This is not a DICOM file");
  const summary = readDicomSummary(input.bytes);
  if (!summary) throw new DomainError("This DICOM file could not be read");

  const storageKey = `${input.patientId}/scans/${input.requestId}/${randomUUID()}.dcm`;
  await storage.save(storageKey, input.bytes);
  try {
    const result = await db.transaction(async (tx) => {
      await lockDraft(tx, input.patientId, input.requestId);
      const [used] = await tx
        .select({ bytes: sum(requestScan.totalBytes).mapWith(Number) })
        .from(requestScan)
        .where(eq(requestScan.requestId, input.requestId));
      if ((used?.bytes ?? 0) + input.bytes.length > MAX_REQUEST_SCAN_BYTES) {
        throw new DomainError("This case has reached the 4 GB limit for scans");
      }
      const [scan] = await tx
        .insert(requestScan)
        .values({
          requestId: input.requestId,
          studyUid: summary.studyUid,
          seriesUid: summary.seriesUid,
          seriesNumber: summary.seriesNumber,
          seriesDescription: summary.seriesDescription,
          modality: summary.modality,
          studyDate: summary.studyDate,
          description: summary.description,
          dicomPatientName: summary.patientName,
        })
        .onConflictDoUpdate({ target: [requestScan.requestId, requestScan.seriesUid], set: { seriesUid: summary.seriesUid } })
        .returning({ id: requestScan.id, thumbnailKey: requestScan.thumbnailKey });
      if (!scan) throw new Error("Scan was not recorded");
      const inserted = await tx
        .insert(requestScanFile)
        .values({ scanId: scan.id, sopInstanceUid: summary.sopInstanceUid, instanceNumber: summary.instanceNumber, storageKey, sizeBytes: input.bytes.length })
        .onConflictDoNothing()
        .returning({ id: requestScanFile.id });
      if (inserted.length === 0) return { status: "duplicate" as const, scanId: scan.id, thumbnail: null };
      await tx
        .update(requestScan)
        .set({
          fileCount: sql`${requestScan.fileCount} + 1`,
          totalBytes: sql`${requestScan.totalBytes} + ${input.bytes.length}`,
        })
        .where(eq(requestScan.id, scan.id));
      return { status: "added" as const, scanId: scan.id, needsThumbnail: !scan.thumbnailKey };
    });
    if (result.status === "duplicate") {
      await storage.delete(storageKey);
      return { status: "duplicate", scanId: result.scanId };
    }
    if ("needsThumbnail" in result && result.needsThumbnail) await addThumbnail(db, storage, input.patientId, result.scanId, input.bytes);
    return { status: "added", scanId: result.scanId };
  } catch (error) {
    await storage.delete(storageKey);
    throw error;
  }
}

/** Saves a preview for a series that has none yet. A file that can't be previewed is simply skipped. */
async function addThumbnail(db: Database, storage: FileStorage, patientId: string, scanId: string, bytes: Uint8Array) {
  const png = renderDicomThumbnail(bytes);
  if (!png) return;
  const key = `${patientId}/scans/thumbnails/${randomUUID()}.png`;
  await storage.save(key, png);
  const updated = await db
    .update(requestScan)
    .set({ thumbnailKey: key })
    .where(and(eq(requestScan.id, scanId), isNull(requestScan.thumbnailKey)))
    .returning({ id: requestScan.id });
  // Another upload of the same series got there first.
  if (updated.length === 0) await storage.delete(key);
}

export async function removeScan(db: Database, storage: FileStorage, patientId: string, requestId: string, scanId: string) {
  const keys = await db.transaction(async (tx) => {
    await lockDraft(tx, patientId, requestId);
    const files = await tx
      .select({ key: requestScanFile.storageKey })
      .from(requestScanFile)
      .innerJoin(requestScan, eq(requestScan.id, requestScanFile.scanId))
      .where(and(eq(requestScan.id, scanId), eq(requestScan.requestId, requestId)));
    const deleted = await tx
      .delete(requestScan)
      .where(and(eq(requestScan.id, scanId), eq(requestScan.requestId, requestId)))
      .returning({ thumbnailKey: requestScan.thumbnailKey });
    if (deleted.length === 0) throw new NotFoundError("Scan");
    return [...files.map((f) => f.key), ...(deleted[0]?.thumbnailKey ? [deleted[0].thumbnailKey] : [])];
  });
  await Promise.allSettled(keys.map((key) => storage.delete(key)));
}

/** Uploads a report as a medical record, attaches it to the draft request and, if turned on, summarises it. */
export async function addRequestReport(
  db: Database,
  storage: FileStorage,
  input: { patientId: string; requestId: string; file: UploadFile },
  summarizer: DocumentSummarizer | null = null,
): Promise<string> {
  await db.transaction((tx) => lockDraft(tx, input.patientId, input.requestId));
  const [recordId] = await uploadRecords(db, storage, {
    patientId: input.patientId,
    category: "report",
    notes: null,
    files: [input.file],
  });
  if (!recordId) throw new Error("Report was not stored");
  try {
    await db.transaction(async (tx) => {
      await lockDraft(tx, input.patientId, input.requestId);
      await tx.insert(requestRecord).values({ requestId: input.requestId, recordId });
    });
  } catch (error) {
    await deleteRecord(db, storage, input.patientId, recordId);
    throw error;
  }
  const [stored] = await db.select({ mimeType: medicalRecord.mimeType }).from(medicalRecord).where(eq(medicalRecord.id, recordId));
  const summary = await trySummarize(summarizer, { bytes: input.file.bytes, mimeType: stored?.mimeType ?? "", filename: input.file.name });
  if (summary) await db.update(medicalRecord).set({ summary }).where(eq(medicalRecord.id, recordId));
  return recordId;
}

/** Removes a report from a draft request and deletes the record that was uploaded for it. */
export async function removeRequestReport(db: Database, storage: FileStorage, patientId: string, requestId: string, recordId: string) {
  await db.transaction(async (tx) => {
    await lockDraft(tx, patientId, requestId);
    const removed = await tx
      .delete(requestRecord)
      .where(and(eq(requestRecord.requestId, requestId), eq(requestRecord.recordId, recordId)))
      .returning();
    if (removed.length === 0) throw new NotFoundError("Report");
  });
  await deleteRecord(db, storage, patientId, recordId);
}

/** Step 1 done: at least one scan or report, and the patient's confirmation. */
export async function confirmRequestFiles(db: Database, patientId: string, requestId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDraft(tx, patientId, requestId);
    const [scans] = await tx.select({ value: count() }).from(requestScan).where(eq(requestScan.requestId, requestId));
    const [reports] = await tx.select({ value: count() }).from(requestRecord).where(eq(requestRecord.requestId, requestId));
    if ((scans?.value ?? 0) + (reports?.value ?? 0) === 0) {
      throw new DomainError("Add at least one scan or report to continue");
    }
    await tx.update(medicalRequest).set({ filesConfirmedAt: new Date(), updatedAt: new Date() }).where(eq(medicalRequest.id, requestId));
  });
}

/** Step 2: the reason for the second opinion and the patient's questions, replacing earlier ones. */
export async function saveRequestQuestions(
  db: Database,
  patientId: string,
  requestId: string,
  input: { reason: string; questions: string[] },
): Promise<void> {
  const questions = input.questions.map((q) => q.trim()).filter(Boolean);
  if (questions.length > MAX_CASE_QUESTIONS) throw new DomainError(`You can ask up to ${MAX_CASE_QUESTIONS} questions`);
  await db.transaction(async (tx) => {
    const current = await lockDraft(tx, patientId, requestId);
    if (!current.filesConfirmedAt) throw new DomainError("Upload your scans and reports first");
    await tx.delete(requestQuestion).where(eq(requestQuestion.requestId, requestId));
    if (questions.length > 0) {
      await tx.insert(requestQuestion).values(questions.map((text, position) => ({ requestId, position, text })));
    }
    await tx
      .update(medicalRequest)
      .set({ reason: input.reason.trim(), questionsSavedAt: new Date(), updatedAt: new Date() })
      .where(eq(medicalRequest.id, requestId));
  });
}

/** Step 3: sends the request to the CrossDx team, who choose the specialists. The request is then locked. */
export async function submitRequest(db: Database, patientId: string, requestId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const current = await lockDraft(tx, patientId, requestId);
    if (!current.filesConfirmedAt || !current.questionsSavedAt) throw new DomainError("Finish the earlier steps first");
    await tx
      .update(medicalRequest)
      .set({ status: "submitted", submittedAt: new Date(), updatedAt: new Date() })
      .where(eq(medicalRequest.id, requestId));
    await recordCaseEvent(tx, { requestId, type: "request.submitted", from: "draft", to: "submitted", actor: "patient", actorId: patientId });
    await recordActivity(tx, {
      patientId,
      type: "request.submitted",
      summary: `Sent case #${current.number} to the CrossDx team`,
      metadata: { requestId },
    });
  });
}
