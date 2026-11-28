import { Bell, CircleCheck, CircleSlash, ClipboardList, FileText, Stethoscope, Users } from "lucide-react";
import Link from "next/link";
import type { DisplayStatus } from "@/lib/domain/cases";
import { formatDateShort, plural } from "@/lib/format";

type Props = {
  id: string;
  status: DisplayStatus;
  submittedAt: Date | null;
  openInvoiceId: string | null;
  specialists: number;
  opinions: { submitted: number; total: number };
  cancelReason: string | null;
};

const tone = {
  info: "border-line bg-teal-surface",
  action: "border-[#ecdcbc] bg-[#fbf7ee]",
  done: "border-line bg-success-surface",
  closed: "border-line bg-white",
} as const;

/** What is happening with the request or case now, and what (if anything) the patient should do. */
export function CaseStatusBanner(props: Props) {
  const content = describe(props);
  if (!content) return null;
  const { icon: Icon, title, body, action, kind } = content;
  return (
    <section className={`flex flex-wrap items-center gap-[16px] rounded-[12px] border p-[20px] sm:p-[24px] ${tone[kind]}`}>
      <span
        className={`flex size-[44px] shrink-0 items-center justify-center rounded-[8px] bg-white ${
          kind === "action" ? "text-[#926b27]" : kind === "closed" ? "text-body" : "text-teal-heading"
        }`}
      >
        <Icon size={22} strokeWidth={1.75} />
      </span>
      <div className="flex min-w-[220px] flex-1 flex-col gap-[4px]">
        <p className="text-[16px] leading-[22px] font-semibold text-ink">{title}</p>
        <p className="text-[13px] leading-[20px] whitespace-pre-wrap text-body">{body}</p>
      </div>
      {action && (
        <Link
          href={action.href}
          className="flex h-[44px] items-center justify-center rounded-[8px] bg-action px-[20px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover"
        >
          {action.label}
        </Link>
      )}
    </section>
  );
}

function describe({ id, status, submittedAt, openInvoiceId, specialists, opinions, cancelReason }: Props) {
  switch (status) {
    case "submitted":
      return {
        kind: "info" as const,
        icon: Users,
        title: "Our team is choosing your specialists",
        body: `You sent this request${submittedAt ? ` on ${formatDateShort(submittedAt)}` : ""}. We'll notify you by SMS and here in the portal with your specialist team, the service details and the payment amount.`,
      };
    case "pending_payment":
      return {
        kind: "action" as const,
        icon: Bell,
        title: "Your specialists are ready",
        body: `Our team chose ${plural(specialists, "specialist")} for your case. Review them and pay to start the review.`,
        action: openInvoiceId ? { href: `/pay/${openInvoiceId}`, label: "Review and pay" } : undefined,
      };
    case "paid":
    case "preparing_review":
      return {
        kind: "info" as const,
        icon: ClipboardList,
        title: "We're preparing your review",
        body: "Thank you for your payment. We're preparing your records and coordinating your specialists, and will let you know when they start.",
      };
    case "under_review":
      return {
        kind: "info" as const,
        icon: Stethoscope,
        title: "Your specialists are reviewing your case",
        body: `${opinions.submitted} of ${plural(opinions.total, "opinion")} in. A specialist may ask you a question in the meantime.`,
      };
    case "report_preparation":
      return {
        kind: "info" as const,
        icon: FileText,
        title: "All opinions are in",
        body: "We're consolidating your specialists' opinions into your final report. We'll notify you when it's ready.",
      };
    case "completed":
      return {
        kind: "done" as const,
        icon: CircleCheck,
        title: "Your final report is ready",
        body: "Read the CrossDx report and each specialist's opinion.",
        action: { href: `/portal/cases/${id}?tab=report`, label: "Read report" },
      };
    case "cancelled":
      return { kind: "closed" as const, icon: CircleSlash, title: "This case was cancelled", body: cancelReason ?? "Nothing was charged." };
    case "refunded":
      return {
        kind: "closed" as const,
        icon: CircleSlash,
        title: "This case was cancelled and refunded",
        body: `${cancelReason ? `${cancelReason}\n` : ""}Your payment was refunded to your original payment method.`,
      };
    default:
      return null;
  }
}
