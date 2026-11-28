import { Bell, CreditCard, LockKeyhole, Search, ShieldCheck, Users, Zap } from "lucide-react";

const NEXT_STEPS = [
  { icon: Search, text: "We review your medical records and reason for consultation." },
  { icon: Users, text: "Our team selects the right specialists for your case." },
  { icon: Bell, text: "You’ll receive a notification with the specialist team, service details and payment amount." },
  { icon: CreditCard, text: "After payment, specialists will begin their review." },
] as const;

/** "What happens next?" on the Request step and its confirmation. */
export function WhatHappensNext({ compact = false }: { compact?: boolean }) {
  return (
    <section
      className={`flex w-full flex-col rounded-[24px] bg-teal-surface ${
        compact ? "gap-[14px] px-[22px] py-[20px]" : "gap-[18px] px-[20px] py-[24px] sm:px-[33px]"
      }`}
    >
      <h2
        className={`font-semibold text-teal-heading ${
          compact ? "text-[20px] leading-[28px]" : "text-[24px] leading-[34px] sm:text-[30px] sm:leading-[46px]"
        }`}
      >
        What happens next?
      </h2>
      <ol className={`flex flex-col ${compact ? "gap-[10px]" : "gap-[18px]"}`}>
        {NEXT_STEPS.map(({ icon: Icon, text }) => (
          <li key={text} className={`flex items-start text-body ${compact ? "gap-[18px]" : "gap-[20px] sm:gap-[30px]"}`}>
            <Icon size={compact ? 20 : 26} strokeWidth={1.5} className="mt-[3px] shrink-0 text-teal-heading" aria-hidden />
            <span
              className={
                compact ? "text-[15px] leading-[22px]" : "text-[16px] leading-[26px] sm:text-[20px] sm:leading-[30px]"
              }
            >
              {text}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const ASSURANCES = [
  { icon: ShieldCheck, text: "Verified medical professionals" },
  { icon: LockKeyhole, text: "Your data is securely protected" },
  { icon: Zap, text: "Fast and reliable service" },
] as const;

export function TrustAssurances() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-[24px] gap-y-[10px] text-[13px] leading-[20px] font-medium whitespace-nowrap text-body lg:w-[760px] lg:flex-nowrap">
      {ASSURANCES.map(({ icon: Icon, text }, index) => (
        <li key={text} className="flex items-center gap-[9px]">
          {index > 0 && <span aria-hidden className="mr-[15px] hidden h-[19px] w-px bg-teal sm:block" />}
          <Icon size={22} strokeWidth={1.5} fill={Icon === Zap ? "currentColor" : "none"} className="shrink-0 text-teal-heading" aria-hidden />
          {text}
        </li>
      ))}
    </ul>
  );
}
