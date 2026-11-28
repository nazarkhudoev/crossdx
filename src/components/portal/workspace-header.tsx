import { ChevronRight, ShieldCheck } from "lucide-react";
import Link from "next/link";

export function WorkspaceHeader({ page, className = "lg:px-[40px]" }: { page: string; className?: string }) {
  return (
    <div className={`flex h-[76px] shrink-0 items-center justify-between border-b border-line bg-white px-[20px] ${className}`}>
      <nav aria-label="Breadcrumb" className="flex items-center gap-[12px] text-[13px] leading-[20px]">
        <Link href="/portal" className="text-muted hover:text-ink">
          Patient portal
        </Link>
        <ChevronRight size={14} strokeWidth={1.75} className="text-ink" />
        <span aria-current="page" className="text-ink">
          {page}
        </span>
      </nav>
      <p className="flex items-center gap-[8px] text-[12px] leading-[18px] text-muted">
        <ShieldCheck size={16} strokeWidth={1.75} />
        Private &amp; secure
      </p>
    </div>
  );
}

export function SectionHeading({ title, action }: { title: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-[12px]">
      <h2 className="text-[17px] leading-[24px] font-semibold text-ink">{title}</h2>
      {action && (
        <Link href={action.href} className="flex items-center gap-[6px] text-[13px] leading-[20px] font-medium text-action hover:underline">
          {action.label}
          <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex w-full flex-col items-start gap-[14px] rounded-[12px] border border-line bg-white p-[24px]">
      <span className="flex size-[44px] items-center justify-center rounded-[8px] bg-icon-surface text-action">{icon}</span>
      <div className="flex flex-col gap-[6px]">
        <p className="text-[16px] leading-[22px] font-semibold text-ink">{title}</p>
        <div className="text-[13px] leading-[20px] text-body">{children}</div>
      </div>
    </div>
  );
}
