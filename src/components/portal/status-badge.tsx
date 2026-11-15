import type { ShareStatus } from "@/lib/domain/shares";

const STYLES: Record<ShareStatus, { label: string; className: string; dot: string }> = {
  active: { label: "Active", className: "bg-success-surface text-action", dot: "bg-action" },
  expired: { label: "Expired", className: "bg-subtle text-body", dot: "bg-muted" },
  revoked: { label: "Revoked", className: "bg-danger-surface text-danger", dot: "bg-danger" },
};

export function ShareStatusBadge({ status }: { status: ShareStatus }) {
  const style = STYLES[status];
  return (
    <span className={`flex shrink-0 items-center gap-[6px] rounded-full px-[10px] py-[5px] text-[12px] font-medium ${style.className}`}>
      <span className={`size-[5px] rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}
