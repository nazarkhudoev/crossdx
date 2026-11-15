"use client";

import { ArrowRight, ChevronDown, Globe, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { COUNTRIES, DEFAULT_COUNTRY, isValidE164, toE164 } from "@/lib/domain/phone";
import { ProgressTracker } from "./progress";

export function PhoneForm({ flow }: { flow: "sign-up" | "log-in" }) {
  const router = useRouter();
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY.code);
  const [national, setNational] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const country = COUNTRIES.find((c) => c.code === countryCode) ?? DEFAULT_COUNTRY;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const phone = toE164(country.dialCode, national);
    if (!isValidE164(phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    setPending(true);
    setError(null);
    const { error: sendError } = await authClient.phoneNumber.sendOtp({ phoneNumber: phone });
    if (sendError) {
      setPending(false);
      setError(sendError.message ?? "We couldn't send the code. Please try again.");
      return;
    }
    const params = new URLSearchParams({ phone, flow });
    router.push(`/sign-up/verify?${params.toString()}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-[500px] flex-col gap-[32px]" noValidate>
      {flow === "sign-up" ? (
        <ProgressTracker current={1} />
      ) : (
        <div className="flex flex-col gap-[12px]">
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Welcome back</h1>
          <p className="text-[15px] leading-[22px] text-body">
            Enter your phone number and we&apos;ll send you a code to log in.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-[22px]">
        <div className="flex flex-col gap-[8px]">
          <label htmlFor="country" className="text-[14px] leading-[20px] font-medium text-ink">
            Country
          </label>
          <div className="relative flex h-[52px] items-center gap-[10px] rounded-[10px] border border-line bg-white px-[16px] focus-within:border-[1.5px] focus-within:border-action">
            <Globe size={18} strokeWidth={1.75} className="shrink-0 text-ink" />
            <select
              id="country"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="field-reset h-full flex-1 text-[15px] leading-[22px] text-ink"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown size={20} strokeWidth={1.75} className="pointer-events-none shrink-0 text-ink" />
          </div>
        </div>

        <div className="flex flex-col gap-[8px]">
          <label htmlFor="phone" className="text-[14px] leading-[20px] font-medium text-ink">
            Phone number
          </label>
          <div
            className={`flex h-[52px] items-center gap-[14px] rounded-[10px] border bg-white px-[16px] focus-within:border-[1.5px] focus-within:border-action ${
              error ? "border-danger" : "border-line"
            }`}
          >
            <span className="text-[14px] leading-[20px] font-medium text-ink">{country.dialCode}</span>
            <span className="h-[24px] w-px shrink-0 bg-line" />
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus
              value={national}
              onChange={(e) => setNational(e.target.value.replace(/[^\d\s-]/g, ""))}
              placeholder={country.example}
              aria-invalid={Boolean(error)}
              aria-describedby="phone-help"
              className="field-reset h-full flex-1 text-[15px] leading-[22px] text-ink caret-action"
            />
          </div>
          <p id="phone-help" role={error ? "alert" : undefined} className={`text-[12px] leading-[18px] ${error ? "text-danger" : "text-body"}`}>
            {error ?? "Enter your mobile number without the country code."}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-[16px]">
        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] items-center justify-between gap-[14px] rounded-[10px] border border-action bg-action px-[20px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-70"
        >
          {pending ? "Sending code…" : "Send verification code"}
          <ArrowRight size={19} strokeWidth={1.75} />
        </button>
        <p className="w-full text-center text-[12px] leading-[18px] text-body">
          We&apos;ll send a one-time code by SMS. Standard message rates may apply.
        </p>
      </div>

      <p className="flex items-center justify-center gap-[7px] text-[12px] leading-[18px] text-body">
        <LockKeyhole size={14} strokeWidth={1.75} />
        Your information is kept private and secure.
      </p>
    </form>
  );
}
