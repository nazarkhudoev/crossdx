import { Check, CircleSlash } from "lucide-react";
import { CASE_WORKFLOW, type DisplayStatus } from "@/lib/domain/cases";
import { formatDateShort } from "@/lib/format";

type Event = { type: string; toStatus: string | null; createdAt: Date };

const STEPS = [{ status: "submitted", label: "Request sent" }, ...CASE_WORKFLOW] as const;

/**
 * The case's progress, from the request to the final report, with the date each
 * step was reached (from the case history). A cancelled case ends where it stopped.
 */
export function CaseProgressCard({ status, events }: { status: DisplayStatus; events: Event[] }) {
  const reachedAt = new Map<string, Date>();
  for (const e of events) {
    if (e.toStatus && !reachedAt.has(e.toStatus)) reachedAt.set(e.toStatus, e.createdAt);
  }
  const closed = status === "cancelled" || status === "refunded";
  const currentIndex = closed
    ? Math.max(-1, ...STEPS.map((s, i) => (reachedAt.has(s.status) ? i : -1)))
    : STEPS.findIndex((s) => s.status === status);
  const closedAt = closed ? [...events].reverse().find((e) => e.toStatus === status)?.createdAt : undefined;

  return (
    <ol className="flex flex-col">
      {STEPS.map((step, index) => {
        const done = index < currentIndex || (index === currentIndex && (closed || status === "completed"));
        const current = !closed && index === currentIndex && status !== "completed";
        const date = reachedAt.get(step.status);
        if (closed && index > currentIndex) return null;
        return (
          <li key={step.status} className="relative flex gap-[12px] pb-[18px] last:pb-0">
            <StepDot state={done ? "done" : current ? "current" : "todo"} />
            {(index < STEPS.length - 1 || closed) && <span aria-hidden className="absolute top-[24px] bottom-0 left-[11px] w-px bg-line" />}
            <div className="flex flex-col">
              <p className={`text-[14px] leading-[22px] ${current ? "font-semibold text-ink" : done ? "text-ink" : "text-muted"}`}>
                {step.label}
                {current && <span className="sr-only"> (current step)</span>}
              </p>
              {date && (done || current) && <p className="text-[12px] leading-[18px] text-muted">{formatDateShort(date)}</p>}
            </div>
          </li>
        );
      })}
      {closed && (
        <li className="flex gap-[12px]">
          <span className="flex size-[24px] shrink-0 items-center justify-center rounded-full bg-subtle text-body">
            <CircleSlash size={14} strokeWidth={2} />
          </span>
          <div className="flex flex-col">
            <p className="text-[14px] leading-[22px] font-semibold text-ink">{status === "refunded" ? "Cancelled and refunded" : "Cancelled"}</p>
            {closedAt && <p className="text-[12px] leading-[18px] text-muted">{formatDateShort(closedAt)}</p>}
          </div>
        </li>
      )}
    </ol>
  );
}

function StepDot({ state }: { state: "done" | "current" | "todo" }) {
  if (state === "done") {
    return (
      <span className="relative z-[1] flex size-[24px] shrink-0 items-center justify-center rounded-full bg-teal-heading text-white">
        <Check size={14} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span
      className={`relative z-[1] flex size-[24px] shrink-0 items-center justify-center rounded-full border bg-white ${
        state === "current" ? "border-teal-heading" : "border-line-strong"
      }`}
    >
      {state === "current" && <span className="size-[10px] rounded-full bg-teal-heading" />}
    </span>
  );
}

