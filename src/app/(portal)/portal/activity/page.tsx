import { Activity as ActivityIcon, CreditCard, FileText, FolderOpen, Share2, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { listActivity } from "@/lib/queries/activity";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };

function iconFor(type: string) {
  if (type.startsWith("record.")) return <FileText size={18} strokeWidth={1.75} />;
  if (type.startsWith("share.")) return <Share2 size={18} strokeWidth={1.75} />;
  if (type.startsWith("payment.")) return <CreditCard size={18} strokeWidth={1.75} />;
  if (type.startsWith("case.")) return <FolderOpen size={18} strokeWidth={1.75} />;
  return <UserRound size={18} strokeWidth={1.75} />;
}

export default async function ActivityPage() {
  const { user } = await requirePatient();
  const entries = await listActivity(db, user.id);

  return (
    <>
      <WorkspaceHeader page="Activity" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[32px] lg:px-[40px]">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Activity</h1>
          <p className="text-[15px] text-muted">A history of changes to your account, records and sharing.</p>
        </div>
        {entries.length === 0 ? (
          <EmptyState icon={<ActivityIcon size={22} strokeWidth={1.75} />} title="No activity yet">
            Uploads, edits and sharing changes will be listed here.
          </EmptyState>
        ) : (
          <ol className="flex max-w-[918px] flex-col rounded-[12px] border border-line bg-white">
            {entries.map((entry, index) => (
              <li key={entry.id} className={`flex items-center gap-[14px] px-[24px] py-[16px] ${index > 0 ? "border-t border-line" : ""}`}>
                <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[8px] bg-icon-surface text-action">
                  {iconFor(entry.type)}
                </span>
                <p className="min-w-0 flex-1 text-[14px] leading-[20px] text-ink">{entry.summary}</p>
                <time dateTime={entry.createdAt.toISOString()} className="shrink-0 text-[13px] leading-[20px] text-muted">
                  {formatDateTime(entry.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
