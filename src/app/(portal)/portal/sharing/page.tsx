import { Files, Plus, Search, Share2, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { revokeShareAction } from "@/app/actions";
import { ConfirmButton } from "@/components/portal/confirm-button";
import { ShareStatusBadge } from "@/components/portal/status-badge";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { LinkButton } from "@/components/ui/button";
import { db } from "@/lib/db";
import { isShareStatus, SHARE_STATUSES } from "@/lib/domain/shares";
import { formatDateCompact, formatDateTime, plural } from "@/lib/format";
import { listShares, shareMetrics } from "@/lib/queries/shares";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Sharing" };

type Props = { searchParams: Promise<{ status?: string; q?: string }> };

const TAB_LABELS = { active: "Active", expired: "Expired", revoked: "Revoked" } as const;

export default async function SharingPage({ searchParams }: Props) {
  const { user } = await requirePatient();
  const params = await searchParams;
  const status = isShareStatus(params.status) ? params.status : "active";
  const query = (params.q ?? "").trim().slice(0, 100);

  const shares = await listShares(db, user.id);
  const metrics = shareMetrics(shares);
  const visible = shares.filter(
    (s) => s.status === status && (!query || s.recipientName.toLowerCase().includes(query.toLowerCase())),
  );

  const metricCards = [
    { label: "Active shares", value: metrics.activeShares, icon: Share2 },
    { label: "Records shared", value: metrics.recordsShared, icon: Files },
    { label: "Total recipients", value: metrics.totalRecipients, icon: Users },
  ];

  return (
    <>
      <WorkspaceHeader page="Sharing" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[28px] lg:px-[40px]">
        <div className="flex flex-wrap items-center justify-between gap-[16px]">
          <div className="flex flex-col gap-[8px]">
            <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Sharing</h1>
            <p className="text-[15px] text-muted">Manage access to your medical records.</p>
          </div>
          <LinkButton href="/portal/sharing/new" size="lg">
            <Plus size={16} strokeWidth={1.75} />
            Share records
          </LinkButton>
        </div>

        <dl className="flex flex-col gap-[16px] sm:flex-row">
          {metricCards.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex flex-1 flex-col gap-[12px] rounded-[12px] border border-line bg-white p-[20px]">
              <dt className="flex items-center justify-between text-[13px] text-muted">
                {label}
                <Icon size={18} strokeWidth={1.75} className="text-body" />
              </dt>
              <dd className="text-[30px] leading-[1.1] font-semibold tracking-[-0.6px] text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-[20px] px-[20px] pb-[32px] lg:px-[40px]">
        <nav aria-label="Share status" className="flex gap-[4px] rounded-[8px] border border-line bg-white p-[4px]">
          {SHARE_STATUSES.map((value) => (
            <Link
              key={value}
              href={value === "active" ? "/portal/sharing" : `/portal/sharing?status=${value}`}
              aria-current={status === value ? "true" : undefined}
              className={`flex h-[36px] flex-1 items-center justify-center rounded-[6px] text-[13px] ${
                status === value ? "bg-selected font-semibold text-action" : "bg-white text-muted hover:bg-subtle"
              }`}
            >
              {TAB_LABELS[value]}
            </Link>
          ))}
        </nav>

        <form method="get" role="search" className="flex h-[44px] items-center gap-[10px] rounded-[8px] border border-line bg-white px-[14px] focus-within:border-action">
          {status !== "active" && <input type="hidden" name="status" value={status} />}
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-body" />
          <input
            type="search"
            name="q"
            defaultValue={query}
            aria-label="Search by recipient"
            placeholder="Search by recipient..."
            className="field-reset h-full flex-1 text-[13px] text-ink"
          />
        </form>

        {visible.length === 0 ? (
          <EmptyState icon={<Share2 size={22} strokeWidth={1.75} />} title={query ? "No recipients match" : `No ${TAB_LABELS[status].toLowerCase()} shares`}>
            {status === "active" && !query
              ? "When you share records with a doctor, their access appears here until it expires or you revoke it."
              : "Nothing to show here."}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-[16px]">
            {visible.map((share) => (
              <li key={share.id} className="flex flex-col rounded-[12px] border border-line bg-white">
                <div className="flex flex-col gap-[24px] p-[24px]">
                  <div className="flex items-center justify-between gap-[12px]">
                    <div className="flex min-w-0 items-center gap-[14px]">
                      <span className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-icon-surface text-body">
                        <UserRound size={21} strokeWidth={1.75} />
                      </span>
                      <div className="flex min-w-0 flex-col gap-[6px]">
                        <p className="truncate text-[18px] font-semibold text-ink">{share.recipientName}</p>
                        <p className="text-[13px] text-muted">{plural(share.recordCount, "medical record")}</p>
                      </div>
                    </div>
                    <ShareStatusBadge status={share.status} />
                  </div>
                  <dl className="flex flex-col gap-[16px] sm:flex-row sm:gap-[32px]">
                    <div className="flex flex-1 flex-col gap-[7px]">
                      <dt className="text-[12px] text-muted">Created</dt>
                      <dd className="text-[14px] text-ink">{formatDateCompact(share.createdAt)}</dd>
                    </div>
                    <div className="flex flex-1 flex-col gap-[7px]">
                      <dt className="text-[12px] text-muted">{share.status === "revoked" ? "Revoked" : share.status === "expired" ? "Expired" : "Expires"}</dt>
                      <dd className="text-[14px] text-ink">{formatDateCompact(share.revokedAt ?? share.expiresAt)}</dd>
                    </div>
                    <div className="flex flex-1 flex-col gap-[7px]">
                      <dt className="text-[12px] text-muted">Last accessed</dt>
                      <dd className="text-[14px] text-ink">{share.lastAccessedAt ? formatDateTime(share.lastAccessedAt) : "Not yet"}</dd>
                    </div>
                  </dl>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-[12px] border-t border-line px-[24px] py-[14px]">
                  <LinkButton href={`/portal/sharing/${share.id}`} variant="secondary">
                    View details
                  </LinkButton>
                  {share.status === "active" && (
                    <ConfirmButton
                      action={revokeShareAction.bind(null, share.id)}
                      label="Revoke access"
                      confirmLabel="Confirm revoke"
                      pendingLabel="Revoking…"
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
