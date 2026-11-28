import { and, count, eq, sql } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db";
import { invoice, payment } from "@/lib/db/schema";
import { type CardSummary, invoiceTotalCents, type PaymentMethod } from "@/lib/domain/payments";
import { logger } from "@/lib/logger";
import type { PaymentProvider } from "@/lib/payments";
import { recordActivity } from "./activity";
import { DomainError, NotFoundError } from "./errors";
import { onCasePaid } from "./case-workflow";

type NewInvoice = {
  patientId: string;
  caseId?: string | null;
  title: string;
  description?: string | null;
  serviceAmountCents: number;
  feesCents?: number;
  currency?: string;
  dueDate?: string | null;
};

/** Creates an invoice with the next number, e.g. "CDX-1001". */
export async function createInvoice(db: DbExecutor, input: NewInvoice): Promise<string> {
  if (!Number.isInteger(input.serviceAmountCents) || input.serviceAmountCents <= 0) {
    throw new DomainError("The amount must be more than zero");
  }
  if (input.feesCents !== undefined && (!Number.isInteger(input.feesCents) || input.feesCents < 0)) {
    throw new DomainError("Fees cannot be negative");
  }
  return db.transaction(async (tx) => {
    // Serialise numbering so two invoices never get the same number.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('crossdx_invoice_number'))`);
    const [row] = await tx.execute<{ next: number }>(
      sql`select coalesce(max(substring(number from 5)::int), 1000) + 1 as next from ${invoice}`,
    ).then((r) => r.rows);
    const [created] = await tx
      .insert(invoice)
      .values({
        patientId: input.patientId,
        caseId: input.caseId ?? null,
        number: `CDX-${row?.next ?? 1001}`,
        title: input.title,
        description: input.description ?? null,
        serviceAmountCents: input.serviceAmountCents,
        feesCents: input.feesCents ?? 0,
        currency: input.currency ?? "USD",
        dueDate: input.dueDate ?? null,
      })
      .returning({ id: invoice.id });
    if (!created) throw new Error("Invoice was not created");
    return created.id;
  });
}

export type PayInput = {
  patientId: string;
  invoiceId: string;
  method: PaymentMethod;
  card: CardSummary | null;
  receiptEmail: string;
};

export type PayResult = { ok: true; paymentId: string } | { ok: false; message: string };

/**
 * Pays an invoice. The invoice row is locked for the whole attempt, so two
 * submissions cannot both charge; the amount always comes from the invoice.
 * A declined attempt is recorded and the invoice stays open.
 */
export async function payInvoice(db: Database, provider: PaymentProvider, input: PayInput): Promise<PayResult> {
  if (input.method === "card" && !input.card) throw new DomainError("Enter your card details");

  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(invoice)
      .where(and(eq(invoice.id, input.invoiceId), eq(invoice.patientId, input.patientId)))
      .for("update")
      .limit(1);
    if (!current) throw new NotFoundError("Invoice");
    if (current.status === "paid") throw new DomainError("This invoice has already been paid");
    if (current.status === "void") throw new DomainError("This invoice has been cancelled");
    if (current.status === "refunded") throw new DomainError("This invoice has been refunded");

    const amountCents = invoiceTotalCents(current);
    // One key per attempt: a retried request reuses it, a new attempt after a decline does not.
    const [attempts] = await tx.select({ value: count() }).from(payment).where(eq(payment.invoiceId, current.id));
    // With a real provider, keep this call short: the invoice row stays locked until it returns.
    const result = await provider.charge({
      idempotencyKey: `invoice:${current.id}:attempt:${(attempts?.value ?? 0) + 1}`,
      amountCents,
      currency: current.currency,
      method: input.method,
      card: input.card,
      receiptEmail: input.receiptEmail,
    });

    const base = {
      invoiceId: current.id,
      patientId: input.patientId,
      provider: provider.name,
      method: input.method,
      amountCents,
      currency: current.currency,
      cardBrand: input.card?.brand ?? null,
      cardLast4: input.card?.last4 ?? null,
      receiptEmail: input.receiptEmail,
    };

    if (!result.ok) {
      await tx.insert(payment).values({ ...base, status: "failed", failureReason: result.reason });
      return { ok: false, message: result.message };
    }

    const [paid] = await tx
      .insert(payment)
      .values({ ...base, status: "succeeded", providerReference: result.reference })
      .returning({ id: payment.id });
    if (!paid) throw new Error("Payment was not recorded");
    await tx.update(invoice).set({ status: "paid", paidAt: new Date() }).where(eq(invoice.id, current.id));
    if (current.caseId) await onCasePaid(tx, current.caseId);
    await recordActivity(tx, {
      patientId: input.patientId,
      type: "payment.succeeded",
      summary: `Paid invoice ${current.number}`,
      metadata: { invoiceId: current.id, paymentId: paid.id },
    });
    // No email provider yet: the receipt goes to the log, like SMS codes.
    logger.info("DEV EMAIL: payment receipt (not sent)", {
      to: input.receiptEmail,
      invoice: current.number,
      amountCents,
      currency: current.currency,
    });
    return { ok: true, paymentId: paid.id };
  });
}
