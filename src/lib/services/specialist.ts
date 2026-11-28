import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import {
  assignmentImage,
  caseAssignment,
  caseTable,
  expertQuestion,
  medicalRecord,
  medicalRequest,
  patientProfile,
  requestQuestion,
  requestRecord,
  requestScan,
  requestScanFile,
} from "@/lib/db/schema";
import { SPECIALIST_VISIBLE_STATUSES } from "./access";
import { NotFoundError } from "./errors";
import type { StaffContext } from "./staff";

/*
 * What a specialist sees: only the cases they're assigned to (and haven't
 * declined), once the team has started the review.
 */

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

/** The specialist's assignments, newest case first, with what they need for the list. */
export async function listMyAssignments(db: Database, expertId: string) {
  const rows = await db
    .select({
      id: caseAssignment.id,
      label: caseAssignment.label,
      status: caseAssignment.status,
      submittedAt: caseAssignment.submittedAt,
      caseId: caseTable.id,
      caseStatus: caseTable.status,
      reviewStartedAt: caseTable.reviewStartedAt,
      number: medicalRequest.number,
      firstName: patientProfile.firstName,
      lastName: patientProfile.lastName,
    })
    .from(caseAssignment)
    .innerJoin(caseTable, eq(caseTable.id, caseAssignment.caseId))
    .innerJoin(medicalRequest, eq(medicalRequest.id, caseTable.id))
    .leftJoin(patientProfile, eq(patientProfile.userId, caseTable.patientId))
    .where(and(eq(caseAssignment.expertId, expertId), ne(caseAssignment.status, "declined")))
    .orderBy(asc(caseTable.reviewStartedAt), asc(medicalRequest.number));
  const items = rows.map((r) => ({ ...r, patient: [r.firstName, r.lastName].filter(Boolean).join(" ") || "Patient" }));
  const visible = (s: (typeof items)[number]) => SPECIALIST_VISIBLE_STATUSES.includes(s.caseStatus);
  return {
    toAccept: items.filter((i) => visible(i) && i.caseStatus === "under_review" && i.status === "assigned"),
    inProgress: items.filter((i) => visible(i) && i.caseStatus === "under_review" && i.status === "reviewing"),
    submitted: items.filter((i) => visible(i) && i.status === "submitted").reverse(),
    // Assigned, but the patient hasn't paid or the team hasn't started the review yet.
    upcoming: items.filter((i) => ["pending_payment", "paid", "preparing_review"].includes(i.caseStatus)),
  };
}

/** One of the specialist's assignments with the case material, or throws NotFoundError. */
export async function getMyAssignment(db: Database, staff: StaffContext, assignmentId: string) {
  if (!staff.expertId || !isUuid(assignmentId)) throw new NotFoundError("Case");
  const [row] = await db
    .select({ assignment: caseAssignment, case: caseTable, request: medicalRequest, profile: patientProfile })
    .from(caseAssignment)
    .innerJoin(caseTable, eq(caseTable.id, caseAssignment.caseId))
    .innerJoin(medicalRequest, eq(medicalRequest.id, caseTable.id))
    .leftJoin(patientProfile, eq(patientProfile.userId, caseTable.patientId))
    .where(and(eq(caseAssignment.id, assignmentId), eq(caseAssignment.expertId, staff.expertId)))
    .limit(1);
  if (!row || row.assignment.status === "declined" || !SPECIALIST_VISIBLE_STATUSES.includes(row.case.status)) {
    throw new NotFoundError("Case");
  }
  const id = row.case.id;
  const [questions, scans, reports, images, asked] = await Promise.all([
    db.select().from(requestQuestion).where(eq(requestQuestion.requestId, id)).orderBy(asc(requestQuestion.position)),
    listScansWithFrameCounts(db, id),
    db
      .select({ id: medicalRecord.id, title: medicalRecord.title, documentDate: medicalRecord.documentDate, mimeType: medicalRecord.mimeType, summary: medicalRecord.summary })
      .from(requestRecord)
      .innerJoin(medicalRecord, eq(medicalRecord.id, requestRecord.recordId))
      .where(eq(requestRecord.requestId, id))
      .orderBy(asc(medicalRecord.createdAt)),
    db.select().from(assignmentImage).where(eq(assignmentImage.assignmentId, assignmentId)).orderBy(asc(assignmentImage.position)),
    db
      .select()
      .from(expertQuestion)
      .where(and(eq(expertQuestion.caseId, id), eq(expertQuestion.expertId, staff.expertId)))
      .orderBy(asc(expertQuestion.askedAt)),
  ]);
  return {
    ...row.assignment,
    caseId: id,
    number: row.request.number,
    caseStatus: row.case.status,
    reason: row.request.reason,
    patient: row.profile,
    questions,
    scans,
    reports,
    images,
    asked,
  };
}

/** A request's scan series with their file counts. */
export async function listScansWithFrameCounts(db: Database, requestId: string) {
  return db
    .select()
    .from(requestScan)
    .where(eq(requestScan.requestId, requestId))
    .orderBy(asc(requestScan.studyDate), asc(requestScan.seriesNumber), asc(requestScan.createdAt));
}

/** The files of one series of a request, in slice order. */
export async function listScanFrames(db: Database, requestId: string, scanId: string) {
  if (!isUuid(requestId) || !isUuid(scanId)) return null;
  const [scan] = await db
    .select()
    .from(requestScan)
    .where(and(eq(requestScan.id, scanId), eq(requestScan.requestId, requestId)))
    .limit(1);
  if (!scan) return null;
  const frames = await db
    .select({ id: requestScanFile.id, instanceNumber: requestScanFile.instanceNumber })
    .from(requestScanFile)
    .where(eq(requestScanFile.scanId, scanId))
    .orderBy(sql`${requestScanFile.instanceNumber} asc nulls last`, asc(requestScanFile.createdAt));
  return { scan, frames };
}

/** Every DICOM file of a request, grouped by series, for loading the whole case into the DICOM viewer. */
export async function listRequestScanFiles(db: Database, requestId: string) {
  if (!isUuid(requestId)) return [];
  return db
    .select({ id: requestScanFile.id, scanId: requestScan.id, seriesUid: requestScan.seriesUid, sizeBytes: requestScanFile.sizeBytes })
    .from(requestScanFile)
    .innerJoin(requestScan, eq(requestScan.id, requestScanFile.scanId))
    .where(eq(requestScan.requestId, requestId))
    .orderBy(asc(requestScan.studyDate), asc(requestScan.seriesNumber), sql`${requestScanFile.instanceNumber} asc nulls last`, asc(requestScanFile.createdAt));
}

/** One DICOM file of a request, for the viewer. */
export async function getScanFile(db: Database, requestId: string, scanId: string, fileId: string) {
  if (!isUuid(requestId) || !isUuid(scanId) || !isUuid(fileId)) return null;
  const [row] = await db
    .select({ storageKey: requestScanFile.storageKey, sop: requestScanFile.sopInstanceUid })
    .from(requestScanFile)
    .innerJoin(requestScan, eq(requestScan.id, requestScanFile.scanId))
    .where(and(eq(requestScanFile.id, fileId), eq(requestScan.id, scanId), eq(requestScan.requestId, requestId)))
    .limit(1);
  return row ?? null;
}

/** A report attached to a request, for staff. */
export async function getRequestRecord(db: Database, requestId: string, recordId: string) {
  if (!isUuid(requestId) || !isUuid(recordId)) return null;
  const [row] = await db
    .select({ storageKey: medicalRecord.storageKey, mimeType: medicalRecord.mimeType, originalFilename: medicalRecord.originalFilename })
    .from(requestRecord)
    .innerJoin(medicalRecord, eq(medicalRecord.id, requestRecord.recordId))
    .where(and(eq(requestRecord.requestId, requestId), eq(requestRecord.recordId, recordId)))
    .limit(1);
  return row ?? null;
}

/** An opinion image with the case and specialist it belongs to, for the access checks. */
export async function getOpinionImage(db: Database, imageId: string) {
  if (!isUuid(imageId)) return null;
  const [row] = await db
    .select({ storageKey: assignmentImage.storageKey, mimeType: assignmentImage.mimeType, caseId: caseAssignment.caseId, expertId: caseAssignment.expertId })
    .from(assignmentImage)
    .innerJoin(caseAssignment, eq(caseAssignment.id, assignmentImage.assignmentId))
    .where(eq(assignmentImage.id, imageId))
    .limit(1);
  return row?.storageKey && row.mimeType ? row : null;
}

/** Unanswered questions the specialist has asked, for the list badge. */
export async function countUnansweredForExpert(db: Database, expertId: string, caseIds: string[]) {
  if (caseIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ caseId: expertQuestion.caseId, value: sql<number>`count(*)::int` })
    .from(expertQuestion)
    .where(and(eq(expertQuestion.expertId, expertId), inArray(expertQuestion.caseId, caseIds), isNull(expertQuestion.answer)))
    .groupBy(expertQuestion.caseId);
  return new Map(rows.map((r) => [r.caseId, r.value]));
}
