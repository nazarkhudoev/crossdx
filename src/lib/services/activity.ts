import type { DbExecutor } from "@/lib/db";
import { activity } from "@/lib/db/schema";

export type ActivityType =
  | "profile.created"
  | "profile.updated"
  | "record.uploaded"
  | "record.updated"
  | "record.deleted"
  | "share.created"
  | "share.revoked"
  | "payment.succeeded"
  | "request.created"
  | "request.submitted"
  | "request.cancelled"
  | "case.created"
  | "case.paid"
  | "case.review_started"
  | "case.reviewed"
  | "case.completed"
  | "case.cancelled"
  | "case.refunded"
  | "case.answered";

/** Writes one audit entry. Call it inside the same transaction as the change it describes. */
export async function recordActivity(
  tx: DbExecutor,
  entry: { patientId: string; type: ActivityType; summary: string; metadata?: Record<string, unknown> },
): Promise<void> {
  await tx.insert(activity).values(entry);
}
