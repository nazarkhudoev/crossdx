"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { authClient } from "@/lib/auth-client";
import { ProgressTracker } from "./progress";

type Props = {
  phone: string;
  phoneLabel: string;
  flow: "sign-up" | "log-in";
  codeLength: number;
  resendSeconds: number;
  /** Development only: the code that would have been sent by SMS. */
  devCode: string | null;
};

export function VerifyForm({ phone, phoneLabel, flow, codeLength, resendSeconds, devCode }: Props) {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(() => Array(codeLength).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(resendSeconds);
  const [shownDevCode, setShownDevCode] = useState(devCode);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  useEffect(() => setShownDevCode(devCode), [devCode]);

  const code = digits.join("");
  const complete = code.length === codeLength;

  function setFrom(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (!clean) return;
    setError(null);
    setDigits((prev) => {
      const next = [...prev];
      [...clean].slice(0, codeLength - index).forEach((d, i) => (next[index + i] = d));
      return next;
    });
    inputs.current[Math.min(index + clean.length, codeLength - 1)]?.focus();
  }

  function onKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        if (next[index]) next[index] = "";
        else if (index > 0) next[index - 1] = "";
        return next;
      });
      if (!digits[index] && index > 0) inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      inputs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < codeLength - 1) {
      inputs.current[index + 1]?.focus();
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!complete) {
      setError(`Enter all ${codeLength} digits to continue.`);
      return;
    }
    setPending(true);
    setError(null);
    const { error: verifyError } = await authClient.phoneNumber.verify({ phoneNumber: phone, code });
    if (verifyError) {
      setPending(false);
      setDigits(Array(codeLength).fill(""));
      inputs.current[0]?.focus();
      setError(
        verifyError.status === 403 || /attempt/i.test(verifyError.message ?? "")
          ? "Too many attempts. Request a new code."
          : "That code isn't right or has expired. Try again or request a new one.",
      );
      return;
    }
    // The portal sends people without a profile on to the profile step.
    router.replace(flow === "sign-up" ? "/sign-up/profile" : "/portal");
    router.refresh();
  }

  async function resend() {
    setError(null);
    const { error: sendError } = await authClient.phoneNumber.sendOtp({ phoneNumber: phone });
    if (sendError) {
      setError(sendError.message ?? "We couldn't send a new code. Please try again.");
      return;
    }
    setDigits(Array(codeLength).fill(""));
    setSecondsLeft(resendSeconds);
    inputs.current[0]?.focus();
    router.refresh();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-[500px] flex-col items-center gap-[32px]" noValidate>
      {flow === "sign-up" && <ProgressTracker current={2} />}

      <div className="flex w-full flex-col gap-[12px]">
        <div className="flex items-center gap-[6px]">
          <BackButton href={flow === "sign-up" ? "/sign-up" : "/log-in"} />
          <span className="text-[13px] leading-[20px] text-body">Back</span>
          {flow === "sign-up" && (
            <span className="text-[12px] leading-[18px] whitespace-pre text-body">{"  /  STEP 2 OF 3"}</span>
          )}
        </div>
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Check your phone</h1>
        <p className="text-[15px] leading-[22px] text-body">
          Enter the {codeLength}-digit verification code we sent by SMS to {phoneLabel} to confirm your phone number.
        </p>
      </div>

      {shownDevCode && (
        <p className="w-full rounded-[10px] bg-teal-surface px-[14px] py-[11px] text-[12px] leading-[18px] text-teal">
          Development mode: no SMS is sent. Your code is{" "}
          <strong className="font-semibold tracking-[1px]">{shownDevCode}</strong>.
        </p>
      )}

      <div className="flex w-full flex-col gap-[12px]">
        <div className="flex items-start justify-between">
          <label htmlFor="code-0" className="text-[14px] leading-[20px] font-medium text-ink">
            Verification code
          </label>
          <span className="text-[12px] leading-[18px] text-body">Valid for 5 minutes</span>
        </div>
        <div className="flex w-full gap-[8px] sm:gap-[12px]" onPaste={(e) => {
          e.preventDefault();
          setFrom(0, e.clipboardData.getData("text"));
        }}>
          {digits.map((digit, index) => (
            <input
              key={index}
              id={`code-${index}`}
              ref={(el) => {
                inputs.current[index] = el;
              }}
              value={digit}
              onChange={(e) => {
                const value = e.target.value;
                setFrom(index, digit && value.length > 1 ? value.replace(digit, "") : value);
              }}
              onKeyDown={(e) => onKeyDown(index, e)}
              onFocus={(e) => e.target.select()}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              autoFocus={index === 0}
              maxLength={codeLength}
              aria-label={`Digit ${index + 1} of ${codeLength}`}
              aria-invalid={Boolean(error)}
              className={`h-[66px] min-w-0 flex-1 rounded-[10px] border bg-white text-center text-[26px] font-medium text-ink caret-action outline-none focus:border-[1.5px] focus:border-action ${
                error ? "border-danger" : "border-line"
              }`}
            />
          ))}
        </div>
        <p role={error ? "alert" : undefined} className={`text-[12px] leading-[18px] ${error ? "text-danger" : "text-body"}`}>
          {error ?? `Enter all ${codeLength} digits to continue.`}
        </p>
      </div>

      <div className="flex w-full flex-col items-center gap-[20px]">
        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] items-center justify-between gap-[14px] rounded-[10px] border border-action bg-action px-[20px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-70"
        >
          {pending ? "Verifying…" : "Verify & continue"}
          <ArrowRight size={19} strokeWidth={1.75} />
        </button>
        <p className="flex flex-wrap justify-center gap-[6px] text-[13px] leading-[20px] text-body">
          <span>Didn&apos;t receive a code?</span>
          {secondsLeft > 0 ? (
            <span className="font-medium" aria-live="off">
              Resend in {mm}:{ss}
            </span>
          ) : (
            <button type="button" onClick={resend} className="font-medium text-action underline-offset-2 hover:underline">
              Resend code
            </button>
          )}
        </p>
      </div>

      <p className="flex items-center justify-center gap-[7px] text-[12px] leading-[18px] text-body">
        <LockKeyhole size={14} strokeWidth={1.75} />
        Never share your verification code with anyone.
      </p>
    </form>
  );
}
