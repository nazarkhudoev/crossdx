import { FolderPlus, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShareForm } from "@/components/portal/share-form";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { db } from "@/lib/db";
import { formatDateShort } from "@/lib/format";
import { listRecords } from "@/lib/queries/records";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Share records" };

export default async function NewSharePage() {
  const { user } = await requirePatient();
  const records = await listRecords(db, user.id);

  return (
    <>
      <WorkspaceHeader page="Sharing" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[40px] lg:px-[40px]">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Share records</h1>
          <p className="text-[15px] text-muted">Choose who can see which records, and for how long.</p>
        </div>
        <p className="flex max-w-[704px] items-start gap-[10px] text-[12px] leading-[1.6] text-muted">
          <Info size={16} strokeWidth={1.75} className="mt-[1px] shrink-0" />
          This records who you have shared with and for how long. Recipients cannot open records in CrossDx yet, so
          nothing is sent to them.
        </p>
        {records.length === 0 ? (
          <EmptyState icon={<FolderPlus size={22} strokeWidth={1.75} />} title="No records to share yet">
            <Link href="/portal/records/upload" className="font-medium text-action hover:underline">
              Upload a record
            </Link>{" "}
            first, then come back to share it.
          </EmptyState>
        ) : (
          <ShareForm
            records={records.map((r) => ({ id: r.id, title: r.title, category: r.category, date: formatDateShort(r.documentDate) }))}
          />
        )}
      </div>
    </>
  );
}
