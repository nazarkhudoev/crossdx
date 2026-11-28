import { ChevronRight, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { ASSIGNMENT_STATUS_LABELS, type AssignmentStatus } from "@/lib/domain/cases";
import { formatDateShort } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { countUnansweredForExpert, listMyAssignments } from "@/lib/services/specialist";

export const metadata: Metadata = { title: "My cases" };
export const dynamic = "force-dynamic";

type Item = Awaited<ReturnType<typeof listMyAssignments>>["toAccept"][number];

const BADGE: Record<AssignmentStatus, string> = {
  assigned: "bg-[#f8f2e6] text-[#926b27]",
  reviewing: "bg-teal-surface text-teal",
  submitted: "bg-success-surface text-action",
  declined: "bg-subtle text-muted",
};

function List({ items, empty, link = true, waiting }: { items: Item[]; empty: string; link?: boolean; waiting?: Map<string, number> }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-[10px] rounded-[12px] border border-line bg-white p-[20px] text-[13px] leading-[20px] text-body">
        <Inbox size={18} strokeWidth={1.75} /> {empty}
      </p>
    );
  }
  return (
    <ul className="flex flex-col rounded-[12px] border border-line bg-white">
      {items.map((item, index) => {
        const open = waiting?.get(item.caseId) ?? 0;
        const body = (
          <>
            <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <p className="text-[15px] leading-[22px] font-medium text-ink">
                Case #{item.number} · {item.label}
              </p>
              <p className="text-[13px] leading-[20px] text-muted">
                {item.patient}
                {item.reviewStartedAt && ` · review started ${formatDateShort(item.reviewStartedAt)}`}
                {item.submittedAt && ` · submitted ${formatDateShort(item.submittedAt)}`}
                {open > 0 && ` · ${open} question${open === 1 ? "" : "s"} waiting for the patient`}
              </p>
            </div>
            {link ? (
              <>
                <span className={`rounded-[5px] px-[10px] py-[4px] text-[13px] leading-[20px] font-medium ${BADGE[item.status]}`}>
                  {item.status === "assigned" ? "New" : ASSIGNMENT_STATUS_LABELS[item.status]}
                </span>
                <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
              </>
            ) : (
              <span className="rounded-[5px] bg-subtle px-[10px] py-[4px] text-[13px] leading-[20px] font-medium text-body">Not started yet</span>
            )}
          </>
        );
        return (
          <li key={item.id} className={index > 0 ? "border-t border-line" : ""}>
            {link ? (
              <Link href={`/specialist/assignments/${item.id}`} className="flex items-center gap-[16px] px-[24px] py-[16px] hover:bg-subtle/60">
                {body}
              </Link>
            ) : (
              <div className="flex items-center gap-[16px] px-[24px] py-[16px]">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function SpecialistCasesPage() {
  const staff = await requireStaff(["specialist"]);
  if (!staff.expertId) {
    return <p className="text-[15px] leading-[22px] text-body">Your account isn&apos;t linked to a specialist profile yet. Ask a CrossDx admin to fix this.</p>;
  }
  const work = await listMyAssignments(db, staff.expertId);
  const waiting = await countUnansweredForExpert(db, staff.expertId, work.inProgress.map((i) => i.caseId));
  const sections = [
    { title: "New cases to accept", items: work.toAccept, empty: "No new cases." },
    { title: "In progress", items: work.inProgress, empty: "Nothing in progress.", waiting },
    { title: "Coming up", items: work.upcoming, empty: "Nothing coming up.", link: false, note: "You're on these cases; they open once the patient has paid and the team starts the review." },
    { title: "Submitted", items: work.submitted, empty: "No opinions submitted yet." },
  ];
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">My cases</h1>
        <p className="text-[15px] leading-[22px] text-body">Cases the CrossDx team has asked you to review.</p>
      </div>
      {sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-[12px]">
          <div className="flex flex-col gap-[2px]">
            <h2 className="text-[17px] leading-[24px] font-semibold text-ink">
              {section.title} ({section.items.length})
            </h2>
            {section.note && <p className="text-[13px] leading-[20px] text-muted">{section.note}</p>}
          </div>
          <List items={section.items} empty={section.empty} link={section.link} waiting={section.waiting} />
        </section>
      ))}
    </>
  );
}
