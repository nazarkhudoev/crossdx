import { ChevronRight, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CaseStatusBadge } from "@/components/cases/case-status";
import { db } from "@/lib/db";
import { formatDateTime, plural } from "@/lib/format";
import { listTeamWork, type TeamListItem } from "@/lib/services/team";

export const metadata: Metadata = { title: "Requests and cases" };
export const dynamic = "force-dynamic";

function WorkList({ items, empty }: { items: TeamListItem[]; empty: string }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-[10px] rounded-[12px] border border-line bg-white p-[20px] text-[13px] leading-[20px] text-body">
        <Inbox size={18} strokeWidth={1.75} /> {empty}
      </p>
    );
  }
  return (
    <ul className="flex flex-col rounded-[12px] border border-line bg-white">
      {items.map((item, index) => (
        <li key={item.id} className={index > 0 ? "border-t border-line" : ""}>
          <Link href={`/team/requests/${item.id}`} className="flex items-center gap-[16px] px-[24px] py-[16px] hover:bg-subtle/60">
            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <p className="text-[15px] leading-[22px] font-medium text-ink">
                Case #{item.number} · {item.patient}
              </p>
              <p className="text-[13px] leading-[20px] text-muted">
                {formatDateTime(item.since)}
                {item.opinions && item.status === "under_review" && ` · ${item.opinions.submitted} of ${plural(item.opinions.total, "opinion")} in`}
              </p>
            </div>
            <CaseStatusBadge status={item.status} />
            <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function TeamWorkPage() {
  const work = await listTeamWork(db);
  const sections = [
    { title: "New requests: choose specialists", items: work.newRequests, empty: "No requests are waiting." },
    { title: "Paid: start the review", items: work.toStart, empty: "No paid cases are waiting to start." },
    { title: "Under review", items: work.underReview, empty: "No cases are under review." },
    { title: "All opinions in: write the final report", items: work.toReport, empty: "No reports to write." },
    { title: "Waiting for the patient to pay", items: work.awaitingPayment, empty: "Nothing is waiting for payment." },
    { title: "Recently closed", items: work.closed, empty: "Nothing closed yet." },
  ];
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Requests and cases</h1>
        <p className="text-[15px] leading-[22px] text-body">What needs the team&apos;s attention, in the order it arrived.</p>
      </div>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-[12px]">
          <h2 className="text-[17px] leading-[24px] font-semibold text-ink">
            {section.title} ({section.items.length})
          </h2>
          <WorkList items={section.items} empty={section.empty} />
        </section>
      ))}
    </>
  );
}
