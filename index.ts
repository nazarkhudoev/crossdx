import { ChevronRight, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CaseStatusBadge } from "@/components/cases/case-status";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { db } from "@/lib/db";
import { STATUS_LABELS } from "@/lib/domain/cases";
import { formatDateShort } from "@/lib/format";
import { listCases } from "@/lib/queries/cases";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Second Opinions" };

/** Submitted cases and their expert reports. */
export default async function SecondOpinionsPage() {
  const { user } = await requirePatient();
  // Only cases (requests the team has taken on) have specialists' opinions.
  const cases = (await listCases(db, user.id)).filter((c) => c.case !== null);

  return (
    <>
      <WorkspaceHeader page="Second Opinions" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[32px] lg:px-[40px]">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Second Opinions</h1>
          <p className="text-[15px] text-muted">Expert reports on the cases you&apos;ve submitted.</p>
        </div>
        {cases.length === 0 ? (
          <EmptyState icon={<MessagesSquare size={22} strokeWidth={1.75} />} title="No second opinions yet">
            Submit a case and the experts&apos; reports will be collected here.{" "}
            <Link href="/portal" className="font-medium text-action hover:underline">
              Go to my cases
            </Link>
          </EmptyState>
        ) : (
          <ul className="flex max-w-[918px] flex-col rounded-[12px] border border-line bg-white">
            {cases.map((c, index) => (
              <li key={c.id} className={index > 0 ? "border-t border-line" : ""}>
                <Link href={`/portal/cases/${c.id}?tab=report`} className="flex items-center gap-[16px] px-[24px] py-[18px] hover:bg-subtle/60">
                  <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                    <p className="text-[15px] leading-[21px] font-medium text-ink">Case #{c.number}</p>
                    <p className="text-[13px] leading-[20px] text-muted">
                      Submitted {formatDateShort(c.submittedAt ?? c.createdAt)} · {STATUS_LABELS[c.status].detail}
                    </p>
                  </div>
                  <CaseStatusBadge status={c.status} />
                  <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
