import { Bell, FolderPlus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createCaseAction } from "@/app/actions";
import { CaseStatusBadge } from "@/components/cases/case-status";
import { WorkspaceHeader } from "@/components/portal/workspace-header";
import { db } from "@/lib/db";
import { caseHref } from "@/lib/cases/links";
import { CASE_FILTERS, STATUS_LABELS, type CaseFilter, isCaseFilter, matchesFilter } from "@/lib/domain/cases";
import { formatDateShort } from "@/lib/format";
import { listCases } from "@/lib/queries/cases";
import { listUnreadNotifications } from "@/lib/services/notifications";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "My Cases" };

const TAB_LABELS: Record<CaseFilter, string> = { all: "All", active: "Active", complete: "Complete" };

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { user } = await requirePatient();
  const { status } = await searchParams;
  const filter: CaseFilter = isCaseFilter(status) ? status : "all";
  const [all, notices] = await Promise.all([listCases(db, user.id), listUnreadNotifications(db, user.id)]);
  const cases = all.filter((c) => matchesFilter(c.status, filter));

  return (
    <div className="flex min-h-screen flex-col">
      <WorkspaceHeader page="Cases" className="lg:px-[48px]" />
      <div className="flex flex-1 flex-col gap-[28px] bg-subtle px-[20px] pt-[48px] pb-[48px] lg:px-[48px]">
        <div className="flex flex-wrap items-center justify-between gap-[16px]">
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">My Cases</h1>
          <form action={createCaseAction}>
            <button
              type="submit"
              className="flex h-[40px] items-center gap-[8px] rounded-[8px] bg-action px-[14px] text-[13px] leading-[20px] font-medium text-white hover:bg-action-hover"
            >
              <Plus size={16} strokeWidth={1.75} />
              Add Case
            </button>
          </form>
        </div>

        {notices.length > 0 && (
          <ul aria-label="Notifications" className="flex flex-col gap-[12px]">
            {notices.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-[16px] rounded-[12px] border border-[#ecdcbc] bg-[#fbf7ee] p-[20px]">
                <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[8px] bg-white text-[#926b27]">
                  <Bell size={20} strokeWidth={1.75} />
                </span>
                <div className="flex min-w-[220px] flex-1 flex-col gap-[2px]">
                  <p className="text-[15px] leading-[22px] font-semibold text-ink">{n.title}</p>
                  <p className="text-[13px] leading-[20px] text-body">{n.body}</p>
                </div>
                <Link
                  href={n.href}
                  className="flex h-[40px] items-center rounded-[8px] bg-action px-[16px] text-[13px] leading-[20px] font-medium text-white hover:bg-action-hover"
                >
                  {n.actionLabel}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <nav aria-label="Case status" className="mt-[16px] flex gap-[16px] border-b border-line-strong">
          {CASE_FILTERS.map((value) => {
            const active = filter === value;
            return (
              <Link
                key={value}
                href={value === "all" ? "/portal" : `/portal?status=${value}`}
                aria-current={active ? "true" : undefined}
                className={`relative flex h-[52px] min-w-[88px] items-center justify-center px-[12px] text-[14px] leading-[20px] font-medium ${
                  active ? "text-action" : "text-body hover:text-ink"
                }`}
              >
                {TAB_LABELS[value]}
                {active && <span className="absolute inset-x-0 bottom-[-1px] h-[3px] bg-action" />}
              </Link>
            );
          })}
        </nav>

        {cases.length === 0 ? (
          <div className="flex flex-col items-start gap-[14px] rounded-[12px] border border-line-strong bg-white p-[28px]">
            <span className="flex size-[44px] items-center justify-center rounded-[8px] bg-icon-surface text-action">
              <FolderPlus size={22} strokeWidth={1.75} />
            </span>
            <p className="text-[17px] leading-[24px] font-semibold text-ink">
              {filter === "all" ? "Start your first case" : `No ${TAB_LABELS[filter].toLowerCase()} cases`}
            </p>
            <p className="text-[13px] leading-[20px] text-body">
              {filter === "all"
                ? "Upload your scans and reports, ask your questions, and international specialists will review your case."
                : "Cases appear here as they move through review."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-[28px]">
            {cases.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-[32px] gap-y-[16px] rounded-[12px] border border-line-strong bg-white p-[28px] sm:min-h-[152px]">
                <div className="flex min-w-0 flex-1 flex-col gap-[12px]">
                  <div className="flex flex-wrap items-center gap-[12px]">
                    <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Case #{c.number}</h2>
                    <CaseStatusBadge status={c.status} />
                  </div>
                  <p className="flex flex-wrap items-center gap-[12px] text-[13px] leading-[20px] text-body">
                    <span>{formatDateShort(c.submittedAt ?? c.createdAt)}</span>
                    <span className="h-[14px] w-px bg-line-strong" />
                    <span>{STATUS_LABELS[c.status].detail}</span>
                  </p>
                </div>
                <Link
                  href={caseHref(c)}
                  className="rounded-[6px] border border-line-strong bg-subtle px-[18px] py-[10px] text-[14px] leading-[20px] font-medium text-action hover:bg-selected"
                >
                  View case
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
