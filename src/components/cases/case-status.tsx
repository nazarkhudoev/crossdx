import { type DisplayStatus, STATUS_LABELS } from "@/lib/domain/cases";

const STYLES: Record<DisplayStatus, string> = {
  draft: "bg-[#f8f2e6] text-[#926b27]",
  submitted: "bg-teal-surface text-teal",
  pending_payment: "bg-[#f8f2e6] text-[#926b27]",
  paid: "bg-teal-surface text-teal",
  preparing_review: "bg-teal-surface text-teal",
  under_review: "bg-selected text-action",
  report_preparation: "bg-selected text-action",
  completed: "bg-success-surface text-action",
  cancelled: "bg-subtle text-body",
  refunded: "bg-subtle text-body",
};

export function CaseStatusBadge({ status }: { status: DisplayStatus }) {
  return (
    <span className={`shrink-0 rounded-[5px] px-[10px] py-[4px] text-[13px] leading-[20px] font-medium whitespace-nowrap ${STYLES[status]}`}>
      {STATUS_LABELS[status].badge}
    </span>
  );
}
