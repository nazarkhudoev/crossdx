import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import {
  assignmentImage,
  caseAssignment,
  caseEvent,
  caseTable,
  expert,
  expertQuestion,
  invoice,
  medicalRecord,
  medicalRequest,
  requestQuestion,
  requestRecord,
  requestScan,
} from "@/lib/db/schema";
import { displayStatus } from "@/lib/domain/cases";

export type RequestRow = typeof medicalRequest.$inferSelect;
export type CaseRow = typeof caseTable.$inferSelect;

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

/**
 * The patient's requests and cases in one list, newest first. Each item shows
 * its case's status once there is a case, otherwise the request's.
 */
export async function listCases(db: Database, patientId: string) {
  const rows = await db
    .select({ request: medicalRequest, case: caseTable })
    .from(medicalRequest)
    .leftJoin(caseTable, eq(caseTable.id, medicalRequest.id))
    .where(eq(medicalRequest.patientId, patientId))
    .orderBy(desc(medicalRequest.createdAt));
  if (rows.length === 0) return [];
  const open = await db
    .select({ id: invoice.id, caseId: invoice.caseId })
    .from(invoice)
    .where(and(eq(invoice.status, "open"), inArray(invoice.caseId, rows.map((r) => r.request.id))));
  const invoiceByCase = new Map(open.map((i) => [i.caseId, i.id]));
  return rows.map(({ request, case: c }) => ({
    ...request,
    case: c,
    status: displayStatus(request.status, c?.status ?? null),
    requestStatus: request.status,
    openInvoiceId: invoiceByCase.get(request.id) ?? null,
  }));
}

/** A request and its case (if any) with everything the patient may see, for its owner only. */
export async function getCaseForPatient(db: Database, patientId: string, id: string) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ request: medicalRequest, case: caseTable })
    .from(medicalRequest)
    .leftJoin(caseTable, eq(caseTable.id, medicalRequest.id))
    .where(and(eq(medicalRequest.id, id), eq(medicalRequest.patientId, patientId)))
    .limit(1);
  if (!row) return null;
  const [questions, scans, reports, openInvoice, specialists, events] = await Promise.all([
    db.select().from(requestQuestion).where(eq(requestQuestion.requestId, id)).orderBy(asc(requestQuestion.position)),
    db
      .select()
      .from(requestScan)
      .where(eq(requestScan.requestId, id))
      .orderBy(asc(requestScan.studyDate), asc(requestScan.seriesNumber), asc(requestScan.createdAt)),
    db
      .select({
        id: medicalRecord.id,
        title: medicalRecord.title,
        originalFilename: medicalRecord.originalFilename,
        documentDate: medicalRecord.documentDate,
        mimeType: medicalRecord.mimeType,
        sizeBytes: medicalRecord.sizeBytes,
        summary: medicalRecord.summary,
      })
      .from(requestRecord)
      .innerJoin(medicalRecord, eq(medicalRecord.id, requestRecord.recordId))
      .where(eq(requestRecord.requestId, id))
      .orderBy(asc(medicalRecord.createdAt)),
    db
      .select({ id: invoice.id })
      .from(invoice)
      .where(and(eq(invoice.caseId, id), eq(invoice.status, "open")))
      .limit(1),
    row.case ? listCaseSpecialists(db, id) : Promise.resolve([]),
    listCaseEvents(db, id),
  ]);
  return {
    ...row.request,
    requestStatus: row.request.status,
    case: row.case,
    status: displayStatus(row.request.status, row.case?.status ?? null),
    questions,
    scans,
    reports,
    specialists,
    events,
    openInvoiceId: openInvoice[0]?.id ?? null,
  };
}

/** The specialists on a case, in the order the team listed them, with their progress. */
export async function listCaseSpecialists(db: Database, caseId: string) {
  return db
    .select({
      id: caseAssignment.id,
      kind: caseAssignment.kind,
      label: caseAssignment.label,
      status: caseAssignment.status,
      submittedAt: caseAssignment.submittedAt,
      expert,
    })
    .from(caseAssignment)
    .innerJoin(expert, eq(expert.id, caseAssignment.expertId))
    .where(eq(caseAssignment.caseId, caseId))
    .orderBy(asc(caseAssignment.position));
}

/** Submitted opinions with the specialist and annotated images, in the team's order. */
export async function listCaseOpinions(db: Database, caseId: string) {
  const opinions = await db
    .select({ assignment: caseAssignment, expert })
    .from(caseAssignment)
    .innerJoin(expert, eq(expert.id, caseAssignment.expertId))
    .where(and(eq(caseAssignment.caseId, caseId), eq(caseAssignment.status, "submitted")))
    .orderBy(asc(caseAssignment.position));
  if (opinions.length === 0) return [];
  const images = await db
    .select()
    .from(assignmentImage)
    .where(inArray(assignmentImage.assignmentId, opinions.map((o) => o.assignment.id)))
    .orderBy(asc(assignmentImage.position));
  return opinions.map(({ assignment, expert: e }) => ({
    ...assignment,
    expert: e,
    images: images.filter((image) => image.assignmentId === assignment.id),
  }));
}

/** The history of a request and its case, oldest first. */
export async function listCaseEvents(db: Database, requestId: string) {
  return db.select().from(caseEvent).where(eq(caseEvent.requestId, requestId)).orderBy(asc(caseEvent.createdAt));
}

export async function listExpertQuestions(db: Database, caseId: string) {
  return db
    .select({ question: expertQuestion, expertName: expert.name, expertSpecialty: expert.specialty })
    .from(expertQuestion)
    .innerJoin(expert, eq(expert.id, expertQuestion.expertId))
    .where(eq(expertQuestion.caseId, caseId))
    .orderBy(asc(expertQuestion.askedAt));
}

/**
 * An opinion image, only if the case belongs to the patient and its final report
 * has been delivered (opinions are shown to the patient with the final report).
 */
export async function getOpinionImageForPatient(db: Database, patientId: string, caseId: string, imageId: string) {
  if (!isUuid(caseId) || !isUuid(imageId)) return null;
  const [row] = await db
    .select({ storageKey: assignmentImage.storageKey, mimeType: assignmentImage.mimeType })
    .from(assignmentImage)
    .innerJoin(caseAssignment, eq(caseAssignment.id, assignmentImage.assignmentId))
    .innerJoin(caseTable, eq(caseTable.id, caseAssignment.caseId))
    .where(
      and(
        eq(assignmentImage.id, imageId),
        eq(caseTable.id, caseId),
        eq(caseTable.patientId, patientId),
        eq(caseTable.status, "completed"),
      ),
    )
    .limit(1);
  return row?.storageKey && row.mimeType ? row : null;
}

/** Requests that include a medical record (the record page's "Used in" card). */
export async function listCasesForRecord(db: Database, patientId: string, recordId: string) {
  const rows = await db
    .select({ id: medicalRequest.id, number: medicalRequest.number, requestStatus: medicalRequest.status, caseStatus: caseTable.status })
    .from(requestRecord)
    .innerJoin(medicalRequest, eq(medicalRequest.id, requestRecord.requestId))
    .leftJoin(caseTable, eq(caseTable.id, medicalRequest.id))
    .where(and(eq(requestRecord.recordId, recordId), eq(medicalRequest.patientId, patientId)));
  return rows.map((r) => ({ id: r.id, number: r.number, status: displayStatus(r.requestStatus, r.caseStatus) }));
}

/** A series preview, only if the request belongs to the patient. */
export async function getScanThumbnailForPatient(db: Database, patientId: string, requestId: string, scanId: string) {
  if (!isUuid(requestId) || !isUuid(scanId)) return null;
  const [row] = await db
    .select({ key: requestScan.thumbnailKey })
    .from(requestScan)
    .innerJoin(medicalRequest, eq(medicalRequest.id, requestScan.requestId))
    .where(and(eq(requestScan.id, scanId), eq(medicalRequest.id, requestId), eq(medicalRequest.patientId, patientId)))
    .limit(1);
  return row?.key ?? null;
}
