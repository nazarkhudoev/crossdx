import { ChevronRight, LockKeyhole, MessagesSquare, Plus, Share2, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CategoryIcon } from "@/components/portal/category-icon";
import { Greeting } from "@/components/portal/greeting";
import { EmptyState, SectionHeading, WorkspaceHeader } from "@/components/portal/workspace-header";
import { LinkButton } from "@/components/ui/button";
import { db } from "@/lib/db";
import { CATEGORY_LABELS } from "@/lib/domain/records";
import { formatDateLong, formatDateShort, plural } from "@/lib/format";
import { countRecords, listRecords } from "@/lib/queries/records";
import { listShares } from "@/lib/queries/shares";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const { user, profile } = await requirePatient();
  const [recordCount, recent, shares] = await Promise.all([
    countRecords(db, user.id),
    listRecords(db, user.id, { limit: 2 }),
    listShares(db, user.id),
  ]);
  const activeShares = shares.filter((s) => s.status === "active");
  const sharedRecordCount = activeShares.reduce((sum, s) => sum + s.recordCount, 0);
  const latestShare = activeShares[0];

  const stats = [
    { value: recordCount, label: recordCount === 1 ? "Medical record" : "Medical records" },
    { value: 0, label: "Second opinions" },
    { value: sharedRecordCount, label: sharedRecordCount === 1 ? "Shared record" : "Shared records" },
  ];

  return (
    <>
      <WorkspaceHeader page="Overview" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[32px] lg:px-[40px]">
        <div className="flex flex-col gap-[10px]">
          <p className="text-[14px] leading-[20px] font-medium text-action">Overview</p>
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">
            <Greeting name={profile.firstName} />
          </h1>
          <p className="text-[15px] leading-[22px] text-muted">Your medical records in one secure place.</p>
        </div>

        <dl className="flex flex-col gap-[20px] rounded-[12px] border border-line bg-white px-[32px] py-[23px] sm:min-h-[116px] sm:flex-row sm:items-center sm:gap-[32px]">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-1 flex-col-reverse gap-[8px]">
              <dt className="text-[14px] leading-[20px] font-medium text-muted">{stat.label}</dt>
              <dd className="text-[34px] leading-[1.2] font-medium tracking-[-1.02px] text-action">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <section className="flex flex-col gap-[12px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Quick actions</h2>
          <div className="flex flex-wrap gap-[12px]">
            <LinkButton href="/portal/records/upload">
              <Plus size={16} strokeWidth={1.75} />
              Upload record
            </LinkButton>
            <LinkButton href="/portal/sharing/new" variant="secondary">
              Share records
            </LinkButton>
            <LinkButton href="/portal/second-opinions" variant="secondary">
              Request second opinion
            </LinkButton>
          </div>
        </section>

        <section className="flex flex-col gap-[16px]">
          <SectionHeading
            title="Recent medical records"
            action={{ href: "/portal/records", label: recordCount > 0 ? `View all ${plural(recordCount, "record")}` : "Medical records" }}
          />
          {recent.length === 0 ? (
            <EmptyState icon={<Plus size={22} strokeWidth={1.75} />} title="No medical records yet">
              Upload a lab result, scan report or prescription to get started.
            </EmptyState>
          ) : (
            <ul className="flex w-full max-w-[918px] flex-col rounded-[12px] border border-line bg-white">
              {recent.map((record, index) => (
                <li key={record.id} className={index > 0 ? "border-t border-line" : ""}>
                  <Link href={`/portal/records/${record.id}`} className="flex items-center gap-[16px] p-[24px] hover:bg-subtle/60">
                    <span className="flex size-[48px] shrink-0 items-center justify-center rounded-[8px] bg-subtle text-action">
                      <CategoryIcon category={record.category} size={22} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-[6px]">
                      <span className="truncate text-[15px] leading-[21px] font-medium text-ink">{record.title}</span>
                      <span className="text-[13px] leading-[19px] text-muted">{CATEGORY_LABELS[record.category].record}</span>
                    </span>
                    <span className="shrink-0 text-[13px] leading-[20px] text-muted">{formatDateShort(record.documentDate)}</span>
                    <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-[24px] xl:flex-row">
          <section className="flex min-w-0 flex-1 flex-col gap-[16px]">
            <SectionHeading title="Second opinions" action={{ href: "/portal/second-opinions", label: "View all" }} />
            <div className="flex min-h-[234px] flex-col items-start gap-[20px] rounded-[12px] border border-line bg-white p-[24px]">
              <div className="flex items-center gap-[14px]">
                <span className="flex size-[44px] items-center justify-center rounded-[8px] bg-selected text-action">
                  <MessagesSquare size={22} strokeWidth={1.75} />
                </span>
                <div className="flex flex-col gap-[4px]">
                  <p className="text-[16px] leading-[22px] font-semibold text-ink">0 second opinions</p>
                  <p className="text-[13px] leading-[20px] text-muted">No requests yet</p>
                </div>
              </div>
              <p className="text-[13px] leading-[20px] text-body">
                Second opinion requests are not available yet. When they are, your requests and updates will appear here.
              </p>
              <LinkButton href="/portal/second-opinions" variant="secondary">
                View second opinions
              </LinkButton>
            </div>
          </section>

          <section className="flex min-w-0 flex-1 flex-col gap-[16px]">
            <SectionHeading title="Sharing activity" action={{ href: "/portal/sharing", label: "Manage sharing" }} />
            <div className="flex min-h-[234px] flex-col gap-[18px] rounded-[12px] border border-line bg-white p-[24px]">
              {latestShare ? (
                <>
                  <div className="flex items-center justify-between gap-[12px]">
                    <div className="flex min-w-0 items-center gap-[12px]">
                      <span className="flex size-[40px] shrink-0 items-center justify-center rounded-full bg-badge text-body">
                        <UserRound size={20} strokeWidth={1.75} />
                      </span>
                      <div className="flex min-w-0 flex-col gap-[4px]">
                        <p className="truncate text-[16px] leading-[22px] font-semibold text-ink">{latestShare.recipientName}</p>
                        <p className="text-[12px] leading-[18px] text-muted">{plural(latestShare.recordCount, "shared record")}</p>
                      </div>
                    </div>
                    <span className="rounded-full bg-success-surface px-[10px] py-[5px] text-[12px] leading-[18px] text-action">Active</span>
                  </div>
                  <div className="flex flex-col gap-[6px]">
                    <p className="text-[14px] leading-[20px] font-medium text-ink">
                      {activeShares.length === 1 ? "1 active share" : `${activeShares.length} active shares`}
                    </p>
                    <p className="text-[13px] leading-[20px] text-muted">Sharing expires {formatDateLong(latestShare.expiresAt)}</p>
                  </div>
                </>
              ) : (
                <div className="flex flex-1 flex-col items-start gap-[14px]">
                  <div className="flex items-center gap-[12px]">
                    <span className="flex size-[40px] items-center justify-center rounded-full bg-badge text-body">
                      <Share2 size={20} strokeWidth={1.75} />
                    </span>
                    <p className="text-[16px] leading-[22px] font-semibold text-ink">Nothing shared right now</p>
                  </div>
                  <p className="text-[13px] leading-[20px] text-body">Share selected records with a doctor for a limited time.</p>
                </div>
              )}
              <p className="mt-auto flex items-center gap-[8px] border-t border-line pt-[14px] text-[12px] leading-[18px] text-body">
                <LockKeyhole size={14} strokeWidth={1.75} />
                You control who can access your records.
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
