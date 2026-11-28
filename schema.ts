import { ChevronRight, CreditCard, Plus, Receipt } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createExampleInvoiceAction } from "@/app/actions";
import { paymentMethodLabel } from "@/components/payments/invoice-summary";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { invoiceTotalCents } from "@/lib/domain/payments";
import { formatDateCompact, formatDateLong, formatMoney } from "@/lib/format";
import { isTestMode } from "@/lib/payments";
import { getInvoiceForPatient, type InvoiceRow, listInvoices } from "@/lib/queries/invoices";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Payments" };

const STATUS = {
  open: { label: "Due", className: "bg-[#fff6e6] text-[#8a5a00]", dot: "bg-[#c98a0c]" },
  paid: { label: "Paid", className: "bg-success-surface text-action", dot: "bg-action" },
  void: { label: "Cancelled", className: "bg-subtle text-body", dot: "bg-muted" },
  refunded: { label: "Refunded", className: "bg-subtle text-body", dot: "bg-muted" },
} as const;

function StatusBadge({ status }: { status: InvoiceRow["status"] }) {
  const style = STATUS[status];
  return (
    <span className={`flex shrink-0 items-center gap-[6px] rounded-full px-[10px] py-[5px] text-[12px] font-medium ${style.className}`}>
      <span className={`size-[5px] rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

export default async function PaymentsPage() {
  const { user } = await requirePatient();
  const invoices = await listInvoices(db, user.id);
  const due = invoices.filter((i) => i.status === "open");
  const history = invoices.filter((i) => i.status !== "open");
  const paidDetails = await Promise.all(history.filter((i) => i.status === "paid").map((i) => getInvoiceForPatient(db, user.id, i.id)));
  const paymentByInvoice = new Map(paidDetails.flatMap((d) => (d?.payment ? [[d.id, d.payment] as const] : [])));
  const totalDue = due.reduce((sum, i) => sum + invoiceTotalCents(i), 0);
  const canCreateExample = process.env.NODE_ENV !== "production" && isTestMode();

  return (
    <>
      <WorkspaceHeader page="Payments" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[40px] lg:px-[40px]">
        <div className="flex flex-wrap items-center justify-between gap-[16px]">
          <div className="flex flex-col gap-[8px]">
            <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Payments</h1>
            <p className="text-[15px] text-muted">Invoices for your care and your receipts.</p>
          </div>
          {canCreateExample && (
            <form action={createExampleInvoiceAction}>
              <Button type="submit" variant="secondary" size="lg" title="Development only">
                <Plus size={16} strokeWidth={1.75} />
                Create example invoice
              </Button>
            </form>
          )}
        </div>

        <dl className="flex flex-col gap-[16px] sm:flex-row">
          <div className="flex flex-1 flex-col gap-[12px] rounded-[12px] border border-line bg-white p-[20px]">
            <dt className="text-[13px] text-muted">Total due</dt>
            <dd className="text-[30px] leading-[1.1] font-semibold tracking-[-0.6px] text-ink">{formatMoney(totalDue)}</dd>
          </div>
          <div className="flex flex-1 flex-col gap-[12px] rounded-[12px] border border-line bg-white p-[20px]">
            <dt className="text-[13px] text-muted">Invoices due</dt>
            <dd className="text-[30px] leading-[1.1] font-semibold tracking-[-0.6px] text-ink">{due.length}</dd>
          </div>
          <div className="flex flex-1 flex-col gap-[12px] rounded-[12px] border border-line bg-white p-[20px]">
            <dt className="text-[13px] text-muted">Paid invoices</dt>
            <dd className="text-[30px] leading-[1.1] font-semibold tracking-[-0.6px] text-ink">{paymentByInvoice.size}</dd>
          </div>
        </dl>

        <section className="flex flex-col gap-[16px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Due</h2>
          {due.length === 0 ? (
            <EmptyState icon={<CreditCard size={22} strokeWidth={1.75} />} title="Nothing to pay">
              When CrossDx sends you an invoice for your care, it appears here.
            </EmptyState>
          ) : (
            <ul className="flex max-w-[918px] flex-col gap-[12px]">
              {due.map((invoice) => (
                <li key={invoice.id} className="flex flex-wrap items-center gap-[16px] rounded-[12px] border border-line bg-white p-[24px]">
                  <span className="flex size-[44px] shrink-0 items-center justify-center rounded-[8px] bg-icon-surface text-action">
                    <Receipt size={22} strokeWidth={1.75} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                    <p className="truncate text-[16px] leading-[22px] font-semibold text-ink">{invoice.title}</p>
                    <p className="text-[13px] leading-[20px] text-muted">
                      {invoice.number} · {invoice.dueDate ? `Due ${formatDateLong(invoice.dueDate)}` : `Issued ${formatDateCompact(invoice.createdAt)}`}
                    </p>
                  </div>
                  <p className="text-[18px] leading-[24px] font-semibold text-ink">{formatMoney(invoiceTotalCents(invoice), invoice.currency)}</p>
                  <Link
                    href={`/pay/${invoice.id}`}
                    className="flex h-[40px] items-center justify-center rounded-[8px] bg-action px-[18px] text-[13px] font-medium text-white hover:bg-action-hover"
                  >
                    Pay now
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-[16px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">History</h2>
          {history.length === 0 ? (
            <p className="text-[13px] leading-[20px] text-body">Paid and cancelled invoices will be listed here.</p>
          ) : (
            <ul className="flex max-w-[918px] flex-col rounded-[12px] border border-line bg-white">
              {history.map((invoice, index) => {
                const paid = paymentByInvoice.get(invoice.id);
                return (
                  <li key={invoice.id} className={index > 0 ? "border-t border-line" : ""}>
                    <Link href={`/pay/${invoice.id}`} className="flex items-center gap-[16px] px-[24px] py-[18px] hover:bg-subtle/60">
                      <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                        <p className="truncate text-[15px] leading-[21px] font-medium text-ink">{invoice.title}</p>
                        <p className="text-[13px] leading-[20px] text-muted">
                          {invoice.number}
                          {paid && ` · ${paymentMethodLabel(paid)} · ${formatDateCompact(paid.createdAt)}`}
                        </p>
                      </div>
                      <p className="text-[14px] leading-[20px] font-medium text-ink">{formatMoney(invoiceTotalCents(invoice), invoice.currency)}</p>
                      <StatusBadge status={invoice.status} />
                      <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
