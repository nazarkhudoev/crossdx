import { CARD_BRAND_LABELS, type CardBrand, invoiceTotalCents, PAYMENT_METHOD_LABELS } from "@/lib/domain/payments";
import { formatDateLong, formatMoney } from "@/lib/format";
import type { InvoiceRow, PaymentRow } from "@/lib/queries/invoices";

/** The grey "Payment summary" panel beside the checkout form. */
export function InvoiceSummary({ invoice }: { invoice: InvoiceRow }) {
  const total = invoiceTotalCents(invoice);
  return (
    <section aria-labelledby="summary-heading" className="flex flex-col rounded-[16px] border border-line bg-subtle p-[27px]">
      <h2 id="summary-heading" className="text-[17px] leading-[24px] font-semibold text-ink">
        Payment summary
      </h2>
      <div className="mt-[16px] flex flex-wrap items-center gap-[8px]">
        <span className="rounded-[6px] border border-line bg-white px-[9px] py-[2px] text-[12px] leading-[18px] text-body">
          Invoice {invoice.number}
        </span>
        {invoice.status === "paid" && (
          <span className="rounded-[6px] bg-success-surface px-[9px] py-[2px] text-[12px] leading-[18px] font-medium text-action">Paid</span>
        )}
        {invoice.status === "void" && (
          <span className="rounded-[6px] bg-danger-surface px-[9px] py-[2px] text-[12px] leading-[18px] font-medium text-danger">Cancelled</span>
        )}
      </div>

      <p className="mt-[24px] text-[16px] leading-[22px] font-semibold text-ink">{invoice.title}</p>
      {invoice.description && <p className="mt-[7px] text-[13px] leading-[20px] text-body">{invoice.description}</p>}
      {invoice.dueDate && invoice.status === "open" && (
        <p className="mt-[4px] text-[13px] leading-[20px] text-body">Due {formatDateLong(invoice.dueDate)}</p>
      )}

      <span className="mt-[24px] h-px bg-line" />
      <dl className="flex flex-col gap-[18px] py-[23px]">
        <div className="flex items-center justify-between gap-[16px]">
          <dt className="text-[15px] leading-[22px] text-body">Service amount</dt>
          <dd className="text-[14px] leading-[20px] font-medium text-ink">{formatMoney(invoice.serviceAmountCents, invoice.currency)}</dd>
        </div>
        <div className="flex items-center justify-between gap-[16px]">
          <dt className="text-[15px] leading-[22px] text-body">Additional fees</dt>
          <dd className="text-[14px] leading-[20px] font-medium text-ink">{formatMoney(invoice.feesCents, invoice.currency)}</dd>
        </div>
      </dl>
      <span className="h-px bg-line" />

      <div className="flex flex-col pt-[25px] pb-[24px]">
        <p className="text-[14px] leading-[20px] font-medium text-body">{invoice.status === "paid" ? "Total paid" : "Total due today"}</p>
        <p className="mt-[12px] flex items-baseline justify-between gap-[12px]">
          <span className="text-[34px] leading-[1.2] font-medium tracking-[-1.02px] text-ink">{formatMoney(total, invoice.currency)}</span>
          <span className="text-[13px] leading-[20px] font-medium text-body">{invoice.currency}</span>
        </p>
        <p className="mt-[13px] text-[12px] leading-[18px] text-body">One-time payment</p>
      </div>
      <span className="h-px bg-line" />
      <p className="pt-[23px] text-[13px] leading-[20px] text-body">
        {invoice.status === "paid" ? "Keep this page as your receipt." : "Review your invoice before paying."}
        <br />
        Need help? Contact support below.
      </p>
    </section>
  );
}

export function paymentMethodLabel(payment: Pick<PaymentRow, "method" | "cardBrand" | "cardLast4">): string {
  if (payment.method === "card" && payment.cardLast4) {
    const brand = payment.cardBrand ? CARD_BRAND_LABELS[payment.cardBrand as CardBrand] ?? "Card" : "Card";
    return `${brand} ending in ${payment.cardLast4}`;
  }
  return PAYMENT_METHOD_LABELS[payment.method].name;
}
