import { and, desc, eq, isNull } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db";
import { notification, user } from "@/lib/db/schema";
import { logger } from "@/lib/logger";
import type { SmsSender } from "@/lib/sms";

export type NewNotification = {
  patientId: string;
  requestId?: string | null;
  title: string;
  body: string;
  href: string;
  /** The button text, e.g. "Review and pay". */
  actionLabel?: string;
};

/** Saves a portal notification. Call it inside the transaction that makes the change. */
export async function addNotification(tx: DbExecutor, input: NewNotification): Promise<void> {
  await tx.insert(notification).values({ ...input, requestId: input.requestId ?? null, actionLabel: input.actionLabel ?? "View" });
}

/**
 * Texts the patient a short notice. Call it after the change is committed; a
 * failed text is logged and never undoes the change, since the portal shows it too.
 */
export async function textPatient(db: Database, sms: SmsSender, patientId: string, text: string): Promise<void> {
  try {
    const [row] = await db.select({ phone: user.phoneNumber }).from(user).where(eq(user.id, patientId)).limit(1);
    if (!row?.phone) return;
    await sms.sendMessage(row.phone, text);
  } catch (error) {
    logger.warn("could not text the patient", { patientId, error: String(error) });
  }
}

export async function listUnreadNotifications(db: Database, patientId: string) {
  return db
    .select()
    .from(notification)
    .where(and(eq(notification.patientId, patientId), isNull(notification.readAt)))
    .orderBy(desc(notification.createdAt));
}

/** Marks the patient's notifications about a request or its case as read, e.g. once they open it. */
export async function markRequestNotificationsRead(db: DbExecutor, patientId: string, requestId: string): Promise<void> {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.patientId, patientId), eq(notification.requestId, requestId), isNull(notification.readAt)));
}
