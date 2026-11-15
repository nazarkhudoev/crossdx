import { UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { revokeShareAction } from "@/app/actions";
import { CategoryIcon } from "@/components/portal/category-icon";
import { ConfirmButton } from "@/components/portal/confirm-button";
import { ShareStatusBadge } from "@/components/portal/status-badge";
import { WorkspaceHeader } from "@/components/portal/workspace-header";
import { BackButton } from "@/components/ui/back-button";
import { db } from "@/lib/db";
import { CATEGORY_LABELS } from "@/lib/domain/records";
import { formatDateLong, formatDateTime, plural } from "@/lib/format";
import { getShareForPatient } from "@/lib/queries/shares";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Share details" };

export default async function ShareDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePatient();
  const { id } = await params;
  const share = await getShareForPatient(db, user.id, id);
  if (!share) notFound();

  const details = [
    { label: "Created", value: formatDateLong(share.createdAt) },
    { label: share.status === "expired" ? "Expired" : "Expires", value: formatDateLong(share.expiresAt) },
    ...(share.revokedAt ? [{ label: "Revoked", value: formatDateLong(share.revokedAt) }] : []),
    { label: "Last accessed", value: share.lastAccessedAt ? formatDateTime(share.lastAccessedAt) : "Not yet" },
    ...(share.recipientEmail ? [{ label: "Email", value: share.recipientEmail }] : []),
  ];

  return (
    <>
      <WorkspaceHeader page="Sharing" />
      <div className="flex max-w-[998px] flex-col gap-[24px] px-[20px] pt-[36px] pb-[40px] lg:px-[40px]">
        <div className="flex items-center gap-[6px]">
          <BackButton href="/portal/sharing" label="Back to sharing" />
          <span className="text-[13px] leading-[20px] text-body">Back</span>
        </div>

        <div className="flex flex-col rounded-[12px] border border-line bg-white">
          <div className="flex flex-col gap-[24px] p-[24px]">
            <div className="flex items-center justify-between gap-[12px]">
              <div className="flex min-w-0 items-center gap-[14px]">
                <span className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-icon-surface text-body">
                  <UserRound size={21} strokeWidth={1.75} />
                </span>
                <div className="flex min-w-0 flex-col gap-[6px]">
                  <h1 className="truncate text-[18px] font-semibold text-ink">{share.recipientName}</h1>
                  <p className="text-[13px] text-muted">{plural(share.records.length, "medical record")}</p>
                </div>
              </div>
              <ShareStatusBadge status={share.status} />
            </div>
            <dl className="flex flex-col gap-[16px] sm:flex-row sm:flex-wrap sm:gap-[32px]">
              {details.map((item) => (
                <div key={item.label} className="flex min-w-[140px] flex-1 flex-col gap-[7px]">
                  <dt className="text-[12px] text-muted">{item.label}</dt>
                  <dd className="text-[14px] break-words text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {share.status === "active" && (
            <div className="flex justify-end border-t border-line px-[24px] py-[14px]">
              <ConfirmButton
                action={revokeShareAction.bind(null, share.id)}
                label="Revoke access"
                confirmLabel="Confirm revoke"
                pendingLabel="Revoking…"
              />
            </div>
          )}
        </div>

        <section className="flex flex-col gap-[16px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Shared records</h2>
          {share.records.length === 0 ? (
            <p className="text-[13px] leading-[20px] text-body">The records in this share have been deleted.</p>
          ) : (
            <ul className="flex flex-col rounded-[12px] border border-line bg-white">
              {share.records.map((record, index) => (
                <li key={record.id} className={index > 0 ? "border-t border-line" : ""}>
                  <Link href={`/portal/records/${record.id}`} className="flex items-center gap-[16px] px-[24px] py-[16px] hover:bg-subtle/60">
                    <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[8px] bg-subtle text-action">
                      <CategoryIcon category={record.category} size={20} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                      <span className="truncate text-[15px] leading-[21px] font-medium text-ink">{record.title}</span>
                      <span className="text-[13px] leading-[19px] text-muted">{CATEGORY_LABELS[record.category].record}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
