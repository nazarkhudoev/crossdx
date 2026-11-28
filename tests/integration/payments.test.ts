import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { activity, invoice, payment } from "@/lib/db/schema";
import { TestPaymentProvider } from "@/lib/payments/test-provider";
import { getInvoiceForPatient, listInvoices } from "@/lib/queries/invoices";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { createInvoice, payInvoice } from "@/lib/services/invoices";
import { createUser, resetDatabase } from "../helpers";

const visa = (last4 = "4242") => ({ brand: "visa" as const, last4, expMonth: 4, expYear: 2029 });

describe("invoices and payments", () => {
  let patientId: string;
  let invoiceId: string;
  let provider: TestPaymentProvider;

  beforeEach(async () => {
    await resetDatabase();
    patientId = await createUser();
    provider = new TestPaymentProvider();
    invoiceId = await createInvoice(db, {
      patientId, title: "Diagnostic services", description: "CrossDx patient care", serviceAmountCents: 25000, feesCents: 150,
    });
  });

  const pay = (overrides: Partial<Parameters<typeof payInvoice>[2]> = {}) =>
    payInvoice(db, provider, { patientId, invoiceId, method: "card", card: visa(), receiptEmail: "me@example.com", ...overrides });

  it("numbers invoices in order", async () => {
    await createInvoice(db, { patientId, title: "Follow-up", serviceAmountCents: 1000 });
    expect((await listInvoices(db, patientId)).map((i) => i.number).sort()).toEqual(["CDX-1001", "CDX-1002"]);
    await expect(createInvoice(db, { patientId, title: "Free", serviceAmountCents: 0 })).rejects.toThrow(DomainError);
  });

  it("charges the invoice total, marks it paid and records the payment", async () => {
    const result = await pay();
    expect(result.ok).toBe(true);
    const detail = await getInvoiceForPatient(db, patientId, invoiceId);
    expect(detail).toMatchObject({ status: "paid" });
    expect(detail!.paidAt).not.toBeNull();
    expect(detail!.payment).toMatchObject({ amountCents: 25150, currency: "USD", cardBrand: "visa", cardLast4: "4242", provider: "test" });
    const log = await db.select().from(activity).where(eq(activity.patientId, patientId));
    expect(log.map((a) => a.type)).toEqual(["payment.succeeded"]);
  });

  it("never stores a full card number or security code", async () => {
    await pay();
    const columns = Object.keys((await db.select().from(payment))[0]!);
    expect(columns.some((c) => /number|cvc|cvv|pan/i.test(c))).toBe(false);
  });

  it("refuses to take a second payment", async () => {
    await pay();
    await expect(pay()).rejects.toThrow("already been paid");
    expect((await db.select().from(payment)).length).toBe(1);
  });

  it("lets only one of two simultaneous payments through", async () => {
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect((await db.select().from(payment).where(eq(payment.status, "succeeded"))).length).toBe(1);
  });

  it("records a declined card, keeps the invoice open and allows another try", async () => {
    const declined = await pay({ card: visa("0002") });
    expect(declined).toEqual({ ok: false, message: "Your card was declined. Try another card." });
    expect((await getInvoiceForPatient(db, patientId, invoiceId))!.status).toBe("open");
    expect((await db.select().from(payment))[0]).toMatchObject({ status: "failed", failureReason: "card_declined" });
    expect((await pay()).ok).toBe(true);
  });

  it("does not let another patient see or pay the invoice", async () => {
    const stranger = await createUser();
    expect(await getInvoiceForPatient(db, stranger, invoiceId)).toBeNull();
    await expect(pay({ patientId: stranger })).rejects.toThrow(NotFoundError);
    expect(await db.select().from(payment)).toEqual([]);
  });

  it("refuses cancelled invoices and card payments without a card", async () => {
    await expect(pay({ card: null })).rejects.toThrow(DomainError);
    await db.update(invoice).set({ status: "void" }).where(eq(invoice.id, invoiceId));
    await expect(pay()).rejects.toThrow("cancelled");
  });

  it("accepts wallet methods without card details", async () => {
    const result = await pay({ method: "apple_pay", card: null });
    expect(result.ok).toBe(true);
    expect((await getInvoiceForPatient(db, patientId, invoiceId))!.payment).toMatchObject({ method: "apple_pay", cardLast4: null });
  });
});
