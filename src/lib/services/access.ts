import { and, desc, eq, ne } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { accessLog, caseAssignment, caseTable, medicalRequest } from "@/lib/db/schema";
import type { CaseStatus } from "@/lib/domain/cases";
import { logger } from "@/lib/logger";
import type { StaffContext } from "./staff";

/*
 * Which staff may open a patient's request, and a record of who did. Admins and
 * case managers may open any submitted request; a specialist only the cases they
 * are assigned to (and haven't declined), once the review has started.
 */

const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value);

/** Case statuses in which an assigned specialist can see the case. */
export const SPECIALIST_VISIBLE_STATUSES: readonly CaseStatus[] = ["under_review", "report_preparation", "completed"];

export async function canStaffOpenRequest(db: Database, staff: StaffContext, requestId: string): Promise<boolean> {
  if (!isUuid(requestId)) return false;
  if (staff.role === "admin" || staff.role === "case_manager") {
    const [row] = await db
      .select({ id: medicalRequest.id })
      .from(medicalRequest)
      .where(and(eq(medicalRequest.id, requestId), ne(medicalRequest.status, "draft")))
      .limit(1);
    return Boolean(row);
  }
  if (!staff.expertId) return false;
  const [row] = await db
    .select({ status: caseTable.status, assignment: caseAssignment.status })
    .from(caseAssignment)
    .innerJoin(caseTable, eq(caseTable.id, caseAssignment.caseId))
    .where(and(eq(caseAssignment.caseId, requestId), eq(caseAssignment.expertId, staff.expertId)))
    .limit(1);
  return Boolean(row && row.assignment !== "declined" && SPECIALIST_VISIBLE_STATUSES.includes(row.status));
}

/** How each action reads in the access log. */
export const ACCESS_LABELS: Record<string, string> = {
  "case.view": "opened the case",
  "report.view": "opened a report",
  "report.download": "downloaded a report",
  "scan.view": "opened a scan series",
  "scan.download": "downloaded a scan file",
  "opinion_image.view": "opened an opinion image",
};

export type AccessAction = "case.view" | "report.view" | "report.download" | "scan.view" | "scan.download" | "opinion_image.view";

/** Records that a staff member opened something of a patient's. Never fails the request it belongs to. */
export async function logAccess(
  db: Database,
  staff: StaffContext,
  entry: { action: AccessAction; requestId?: string | null; resourceId?: string | null },
): Promise<void> {
  try {
    await db.insert(accessLog).values({
      userId: staff.userId,
      userName: staff.name,
      role: staff.role,
      action: entry.action,
      requestId: entry.requestId ?? null,
      resourceId: entry.resourceId ?? null,
    });
  } catch (error) {
    logger.error("access log write failed", { userId: staff.userId, action: entry.action, error: String(error) });
  }
}

export async function listAccessLog(db: Database, options: { requestId?: string; limit?: number } = {}) {
  const rows = await db
    .select({ log: accessLog, number: medicalRequest.number })
    .from(accessLog)
    .leftJoin(medicalRequest, eq(medicalRequest.id, accessLog.requestId))
    .where(options.requestId ? eq(accessLog.requestId, options.requestId) : undefined)
    .orderBy(desc(accessLog.createdAt))
    .limit(options.limit ?? 200);
  return rows.map((r) => ({ ...r.log, caseNumber: r.number }));
}
