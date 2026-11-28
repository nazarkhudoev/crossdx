import { Check } from "lucide-react";

const SIGN_UP_STEPS = ["Phone", "Verify", "Profile"] as const;
export const CASE_STEPS = ["Scans", "Questions", "Request", "Payment"] as const;

type Props = {
  /** 1-based; earlier steps show a check. */
  current: number;
  steps?: readonly string[];
  /** "case" uses the case flow's look: every label and connector in teal. */
  variant?: "sign-up" | "case";
  label?: string;
};

export function ProgressTracker({
  current,
  steps = SIGN_UP_STEPS,
  variant = "sign-up",
  label = "Sign-up progress",
}: Props) {
  const isCase = variant === "case";
  return (
    <ol className="flex w-full items-center gap-[12px]" aria-label={label}>
      {steps.map((name, index) => {
        const step = index + 1;
        const done = step < current;
        const active = step === current;
        const reached = done || active;
        // In the case flow, Payment stays grey until it is reached (it comes after the team's choice).
        const muted = isCase && !reached && step === steps.length;
        return (
          <li
            key={name}
            aria-current={active ? "step" : undefined}
            className={`flex items-center gap-[9px] ${step < steps.length ? "min-w-0 flex-1" : ""}`}
          >
            <span
              className={`flex size-[28px] shrink-0 items-center justify-center rounded-full border font-medium ${
                isCase
                  ? "text-[12px] leading-[18px] font-normal"
                  : "text-[13px] leading-[20px]"
              } ${
                reached
                  ? "border-teal-heading bg-teal-heading text-white"
                  : muted
                    ? `${current === step - 1 ? "border-[#8e8e93]" : "border-line-strong"} bg-teal-surface text-[#8e8e93]`
                    : isCase
                      ? "border-line-strong bg-teal-surface text-body"
                      : "border-line bg-subtle text-body"
              }`}
            >
              {done ? <Check size={14} strokeWidth={2.5} /> : step}
            </span>
            <span
              className={`text-[13px] leading-[20px] whitespace-nowrap ${
                muted
                  ? "font-medium text-[#8e8e93]"
                  : reached || isCase
                    ? "font-medium text-teal-heading"
                    : "text-body"
              } ${isCase && !active ? "max-sm:hidden" : ""}`}
            >
              {name}
            </span>
            {step < steps.length && (
              <span
                className={`h-px min-w-[12px] flex-1 ${done || isCase ? "bg-teal-heading" : "bg-line"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function CaseProgress({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <ProgressTracker
      current={current}
      steps={CASE_STEPS}
      variant="case"
      label="Case progress"
    />
  );
}
