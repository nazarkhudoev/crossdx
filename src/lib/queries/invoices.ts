import { and, desc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { invoice, payment } from "@/lib/db/schema";

export type InvoiceRow = typeof invoice.$inferSelect;
export type PaymentRow = typeof payment.$inferSelect;

export async function listInvoices(db: Database, patientId: string): Promise<InvoiceRow[]> {
  return db.select().from(invoice).where(eq(invoice.patientId, patientId)).orderBy(desc(invoice.createdAt));
}

/** An invoice and its successful payment, for the owner only. */
export async function getInvoiceForPatient(db: Database, patientId: string, invoiceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return null;
  const [row] = await db
    .select()
    .from(invoice)
    .where(and(eq(invoice.id, invoiceId), eq(invoice.patientId, patientId)))
    .limit(1);
  if (!row) return null;
  const [paid] = await db
    .select()
    .from(payment)
    .where(and(eq(payment.invoiceId, invoiceId), eq(payment.status, "succeeded")))
    .limit(1);
  return { ...row, payment: paid ?? null };
}

/** The email used for the patient's last receipt, to fill in the next checkout. */
export async function lastReceiptEmail(db: Database, patientId: string): Promise<string | null> {
  const [row] = await db
    .select({ email: payment.receiptEmail })
    .from(payment)
    .where(eq(payment.patientId, patientId))
    .orderBy(desc(payment.createdAt))
    .limit(1);
  return row?.email ?? null;
}
