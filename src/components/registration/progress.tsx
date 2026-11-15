import { Check } from "lucide-react";

const STEPS = ["Phone", "Verify", "Profile"] as const;

/** Three-step tracker. `current` is 1-based; earlier steps show a check. */
export function ProgressTracker({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="flex w-full items-center gap-[12px]" aria-label="Sign-up progress">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const done = step < current;
        const active = step === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={`flex items-center gap-[9px] ${step < STEPS.length ? "min-w-0 flex-1" : ""}`}
          >
            <span
              className={`flex size-[28px] shrink-0 items-center justify-center rounded-full border text-[13px] leading-[20px] font-medium ${
                done || active ? "border-teal-heading bg-teal-heading text-white" : "border-line bg-subtle text-body"
              }`}
            >
              {done ? <Check size={14} strokeWidth={2.5} /> : step}
            </span>
            <span
              className={`text-[13px] leading-[20px] ${done || active ? "font-medium text-teal-heading" : "text-body"}`}
            >
              {label}
            </span>
            {step < STEPS.length && <span className={`h-px min-w-0 flex-1 ${done ? "bg-teal-heading" : "bg-line"}`} />}
          </li>
        );
      })}
    </ol>
  );
}
