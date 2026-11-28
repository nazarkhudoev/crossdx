import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import {
  caseAssignment,
  caseTable,
  expert,
  invoice,
  medicalRecord,
  medicalRequest,
  patientProfile,
  payment,
  requestQuestion,
  requestRecord,
  requestScan,
  staffMember,
} from "@/lib/db/schema";
import { type DisplayStatus, displayStatus, opinionProgress } from "@/lib/domain/cases";
import { listCaseEvents, listCaseSpecialists, listExpertQuestions } from "@/lib/queries/cases";
import { DomainError } from "./errors";

/*
 * The CrossDx team's side. Callers must check that the signed-in user is staff
 * (see requireStaff); the changes themselves live in case-workflow.ts.
 */

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

export type TeamListItem = {
  id: string;
  number: number;
  status: DisplayStatus;
  patient: string;
  /** When it reached its current stage, roughly: sent, case created or last change. */
  since: Date;
  opinions: { submitted: number; total: number } | null;
};

/** Everything not yet finished, grouped by what the team has to do; and the latest closed ones. */
export async function listTeamWork(db: Database) {
  const rows = await db
    .select({ request: medicalRequest, case: caseTable, firstName: patientProfile.firstName, lastName: patientProfile.lastName })
    .from(medicalRequest)
    .leftJoin(caseTable, eq(caseTable.id, medicalRequest.id))
    .leftJoin(patientProfile, eq(patientProfile.userId, medicalRequest.patientId))
    .where(inArray(medicalRequest.status, ["submitted", "case_created", "cancelled"]))
    .orderBy(asc(medicalRequest.submittedAt));
  const caseIds = rows.filter((r) => r.case).map((r) => r.request.id);
  const assignments = caseIds.length
    ? await db.select({ caseId: caseAssignment.caseId, status: caseAssignment.status }).from(caseAssignment).where(inArray(caseAssignment.caseId, caseIds))
    : [];

  const items: TeamListItem[] = rows.map((r) => ({
    id: r.request.id,
    number: r.request.number,
    status: displayStatus(r.request.status, r.case?.status ?? null),
    patient: [r.firstName, r.lastName].filter(Boolean).join(" ") || "Unknown patient",
    since: r.case?.updatedAt ?? r.request.submittedAt ?? r.request.updatedAt,
    opinions: r.case ? opinionProgress(assignments.filter((a) => a.caseId === r.request.id)) : null,
  }));
  const pick = (...statuses: DisplayStatus[]) => items.filter((i) => statuses.includes(i.status));
  return {
    newRequests: pick("submitted"),
    awaitingPayment: pick("pending_payment"),
    toStart: pick("paid", "preparing_review"),
    underReview: pick("under_review"),
    toReport: pick("report_preparation"),
    closed: pick("completed", "cancelled", "refunded")
      .sort((a, b) => b.since.getTime() - a.since.getTime())
      .slice(0, 20),
  };
}

/** One request and its case, with everything the team needs. */
export async function getTeamItem(db: Database, id: string) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ request: medicalRequest, case: caseTable, profile: patientProfile })
    .from(medicalRequest)
    .leftJoin(caseTable, eq(caseTable.id, medicalRequest.id))
    .leftJoin(patientProfile, eq(patientProfile.userId, medicalRequest.patientId))
    .where(eq(medicalRequest.id, id))
    .limit(1);
  if (!row || row.request.status === "draft") return null;
  const [questions, scans, reports, specialists, invoices, events, expertQuestions] = await Promise.all([
    db.select().from(requestQuestion).where(eq(requestQuestion.requestId, id)).orderBy(asc(requestQuestion.position)),
    db.select().from(requestScan).where(eq(requestScan.requestId, id)).orderBy(asc(requestScan.studyDate), asc(requestScan.seriesNumber)),
    db
      .select({ id: medicalRecord.id, title: medicalRecord.title, documentDate: medicalRecord.documentDate, summary: medicalRecord.summary })
      .from(requestRecord)
      .innerJoin(medicalRecord, eq(medicalRecord.id, requestRecord.recordId))
      .where(eq(requestRecord.requestId, id))
      .orderBy(asc(medicalRecord.createdAt)),
    row.case ? listCaseSpecialists(db, id) : Promise.resolve([]),
    db.select().from(invoice).where(eq(invoice.caseId, id)).orderBy(desc(invoice.createdAt)),
    listCaseEvents(db, id),
    row.case ? listExpertQuestions(db, id) : Promise.resolve([]),
  ]);
  const latest = invoices[0] ?? null;
  const payments = latest ? await db.select().from(payment).where(eq(payment.invoiceId, latest.id)).orderBy(desc(payment.createdAt)) : [];
  return {
    ...row.request,
    requestStatus: row.request.status,
    case: row.case,
    status: displayStatus(row.request.status, row.case?.status ?? null),
    profile: row.profile,
    questions,
    scans,
    reports,
    specialists,
    progress: opinionProgress(specialists),
    invoice: latest,
    payment: payments.find((p) => p.status === "succeeded") ?? null,
    events,
    expertQuestions,
  };
}

/** Specialists to choose from; hasAccount says whether they can sign in to write their opinion. */
export async function listExperts(db: Database) {
  const rows = await db
    .select({ expert, staffUserId: staffMember.userId, active: staffMember.active })
    .from(expert)
    .leftJoin(staffMember, eq(staffMember.expertId, expert.id))
    .orderBy(asc(expert.specialty), asc(expert.name));
  return rows.map((r) => ({ ...r.expert, hasAccount: Boolean(r.staffUserId && r.active) }));
}

export type NewExpert = { name: string; specialty: string; subspecialty?: string | null; position?: string | null; education?: string | null };

export async function addExpert(db: Database, input: NewExpert): Promise<string> {
  const name = input.name.trim();
  const specialty = input.specialty.trim();
  if (!name || !specialty) throw new DomainError("Enter the specialist's name and specialty");
  const clean = (v?: string | null) => (v?.trim() ? v.trim() : null);
  const [created] = await db
    .insert(expert)
    .values({ name, specialty, subspecialty: clean(input.subspecialty), position: clean(input.position), education: clean(input.education) })
    .returning({ id: expert.id });
  if (!created) throw new Error("Specialist was not added");
  return created.id;
}
