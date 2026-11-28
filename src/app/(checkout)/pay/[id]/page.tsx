import { CircleCheck, CircleSlash } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpecialistList } from "@/components/cases/specialist-list";
import { CheckoutForm } from "@/components/payments/checkout-form";
import { InvoiceSummary, paymentMethodLabel } from "@/components/payments/invoice-summary";
import { CaseProgress } from "@/components/registration/progress";
import { RegistrationShell } from "@/components/registration/shell";
import { LinkButton } from "@/components/ui/button";
import { db } from "@/lib/db";
import { invoiceTotalCents } from "@/lib/domain/payments";
import { formatDateLong, formatMoney } from "@/lib/format";
import { isTestMode } from "@/lib/payments";
import { listCaseSpecialists } from "@/lib/queries/cases";
import { getInvoiceForPatient, lastReceiptEmail } from "@/lib/queries/invoices";
import { markRequestNotificationsRead } from "@/lib/services/notifications";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Make a payment" };

export default async function PayInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePatient();
  const { id } = await params;
  const invoice = await getInvoiceForPatient(db, user.id, id);
  if (!invoice) notFound();

  const total = formatMoney(invoiceTotalCents(invoice), invoice.currency);
  const specialists = invoice.caseId ? (await listCaseSpecialists(db, invoice.caseId)).filter((s) => s.status !== "declined") : [];
  // Opening the invoice is reading the "specialists are ready" notice.
  if (invoice.caseId && invoice.status === "open") await markRequestNotificationsRead(db, user.id, invoice.caseId);
  const testMode = isTestMode();

  return (
    <RegistrationShell context="MAKE A PAYMENT" align="top" prompt="none">
      <div className="flex w-full flex-col gap-[28px] sm:px-[8px] sm:pt-[0px]">
        {invoice.caseId && invoice.status === "open" && (
          <div className="mx-auto w-full max-w-[704px] pb-[24px]">
            <CaseProgress current={4} />
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-[16px]">
          <div className="flex flex-col gap-[8px]">
            <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">
              {invoice.status === "paid" ? "Payment received" : invoice.status === "refunded" ? "Payment refunded" : "Make a payment"}
            </h1>
            <p className="text-[15px] leading-[22px] text-body">
              {invoice.status === "paid"
                ? "Thank you. Your receipt is below."
                : invoice.status === "refunded"
                  ? "This payment was refunded to your original payment method."
                : "Choose how you’d like to pay. Your care, one step closer."}
            </p>
          </div>
          <span className="mt-[8px] flex h-[34px] items-center rounded-[17px] bg-subtle px-[16px] text-[14px] leading-[20px] font-medium text-action sm:min-w-[202px]">
            {testMode ? "Secure checkout · Test" : "Secure checkout"}
          </span>
        </div>

        <div className="flex flex-col gap-[40px] lg:flex-row lg:items-start">
          <div className="min-w-0 lg:max-w-[680px] lg:flex-1">
            {invoice.status === "open" && (
              <CheckoutForm
                invoiceId={invoice.id}
                totalLabel={`${total} ${invoice.currency}`}
                testMode={testMode}
                defaultEmail={(await lastReceiptEmail(db, user.id)) ?? ""}
              />
            )}

            {invoice.status === "paid" && invoice.payment && (
              <div className="flex flex-col gap-[24px]">
                <div className="flex items-center gap-[12px] rounded-[10px] bg-success-surface px-[16px] py-[14px] text-teal">
                  <CircleCheck size={22} strokeWidth={1.75} className="shrink-0" />
                  <p className="text-[14px] leading-[20px]">
                    {total} paid on {formatDateLong(invoice.payment.createdAt)}.
                    {invoice.caseId && (specialists.length > 0 ? " We're preparing your review and will let you know when your specialists start." : " Your case has been sent to our care team.")}
                    {invoice.payment.provider === "test" && " This was a test payment; nothing was charged."}
                  </p>
                </div>
                <dl className="flex flex-col rounded-[12px] border border-line bg-white px-[24px]">
                  {[
                    ["Amount", `${formatMoney(invoice.payment.amountCents, invoice.payment.currency)} ${invoice.payment.currency}`],
                    ["Invoice", invoice.number],
                    ["Paid with", paymentMethodLabel(invoice.payment)],
                    ["Receipt sent to", invoice.payment.receiptEmail],
                    ["Reference", invoice.payment.providerReference ?? invoice.payment.id],
                  ].map(([term, value], index) => (
                    <div key={term} className={`flex min-h-[52px] flex-wrap items-center justify-between gap-x-[16px] py-[12px] ${index > 0 ? "border-t border-[#eff2ef]" : ""}`}>
                      <dt className="text-[13px] leading-[20px] text-muted">{term}</dt>
                      <dd className="min-w-0 text-[14px] leading-[20px] break-all text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-wrap gap-[12px]">
                  {invoice.caseId ? (
                    <>
                      <LinkButton href={`/portal/cases/${invoice.caseId}`} size="lg">
                        View your case
                      </LinkButton>
                      <LinkButton href="/portal/payments" variant="secondary" size="lg">
                        Back to payments
                      </LinkButton>
                    </>
                  ) : (
                    <>
                      <LinkButton href="/portal/payments" size="lg">
                        Back to payments
                      </LinkButton>
                      <LinkButton href="/portal" variant="secondary" size="lg">
                        Go to my cases
                      </LinkButton>
                    </>
                  )}
                </div>
              </div>
            )}

            {invoice.status === "refunded" && (
              <div className="flex flex-col items-start gap-[16px] rounded-[12px] border border-line bg-white p-[24px]">
                <CircleSlash size={22} strokeWidth={1.75} className="text-body" />
                <p className="text-[16px] leading-[22px] font-semibold text-ink">This payment was refunded</p>
                <p className="text-[13px] leading-[20px] text-body">
                  {invoice.caseId ? "The case was cancelled, so we gave your payment back." : "We gave your payment back."} It can take a
                  few days to appear on your statement.
                </p>
                <LinkButton href={invoice.caseId ? `/portal/cases/${invoice.caseId}` : "/portal/payments"} variant="secondary">
                  {invoice.caseId ? "View case" : "Back to payments"}
                </LinkButton>
              </div>
            )}

            {invoice.status === "void" && (
              <div className="flex flex-col items-start gap-[16px] rounded-[12px] border border-line bg-white p-[24px]">
                <CircleSlash size={22} strokeWidth={1.75} className="text-danger" />
                <p className="text-[16px] leading-[22px] font-semibold text-ink">This invoice has been cancelled</p>
                <p className="text-[13px] leading-[20px] text-body">There is nothing to pay. Contact support if you think this is a mistake.</p>
                <LinkButton href="/portal/payments" variant="secondary">
                  Back to payments
                </LinkButton>
              </div>
            )}
          </div>

          {invoice.status === "open" && <OtherWaysToPay className="lg:hidden" />}
          <aside className="flex w-full flex-col gap-[32px] max-lg:order-first lg:w-[384px] lg:shrink-0">
            <InvoiceSummary invoice={invoice} />
            {specialists.length > 0 && (
              <section aria-labelledby="specialists-heading" className="flex flex-col gap-[20px] rounded-[16px] border border-line bg-white p-[27px]">
                <div className="flex flex-col gap-[6px]">
                  <h2 id="specialists-heading" className="text-[17px] leading-[24px] font-semibold text-ink">
                    Your specialist team
                  </h2>
                  <p className="text-[13px] leading-[20px] text-body">Chosen for your case by the CrossDx medical team.</p>
                </div>
                <SpecialistList specialists={specialists} />
              </section>
            )}
            {invoice.status === "open" && <OtherWaysToPay className="max-lg:hidden" />}
          </aside>
        </div>
      </div>
    </RegistrationShell>
  );
}

function OtherWaysToPay({ className }: { className: string }) {
  return (
    <div className={`flex flex-col gap-[10px] ${className}`}>
      <h2 className="text-[16px] leading-[22px] font-semibold text-ink">Other ways to pay</h2>
      <p className="text-[13px] leading-[20px] text-body">
        Prefer a different method?{" "}
        <a href="mailto:support@crossdx.example?subject=Payment%20help" className="font-medium text-action hover:underline">
          Contact our team
        </a>
        <br />
        for help with your payment.
      </p>
    </div>
  );
}
