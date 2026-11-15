"use client";

import { ArrowRight, Check, CircleCheck, LockKeyhole } from "lucide-react";
import { useActionState } from "react";
import { saveSignUpProfileAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";
import { ProfileFields } from "./profile-fields";
import { ProgressTracker } from "./progress";

export function SignUpProfileForm({ phoneLabel }: { phoneLabel: string }) {
  const [state, action, pending] = useActionState(saveSignUpProfileAction, undefined);
  const errors = state?.fieldErrors ?? {};

  return (
    <form action={action} className="flex w-full max-w-[500px] flex-col gap-[32px]" noValidate>
      <ProgressTracker current={3} />

      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-[12px]">
          <p className="text-[12px] leading-[18px] text-muted">STEP 3 OF 3</p>
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">A little more about you</h1>
        </div>
        <div className="flex items-center gap-[8px] rounded-[10px] bg-success-surface px-[14px] py-[11px] text-[12px] leading-[18px] text-teal">
          <CircleCheck size={17} strokeWidth={1.75} className="shrink-0" />
          <span>Phone verified</span>
          <span className="flex-1 text-right">{phoneLabel}</span>
        </div>
      </div>

      <ProfileFields
        values={{
          firstName: state?.values?.firstName ?? "",
          lastName: state?.values?.lastName ?? "",
          dateOfBirth: state?.values?.dateOfBirth ?? "",
          gender: "",
          preferredLanguage: state?.values?.preferredLanguage ?? "",
        }}
        errors={errors}
      />

      <div className="flex flex-col items-center gap-[18px]">
        <div className="flex w-full flex-col gap-[6px]">
          <label className="group flex w-full cursor-pointer items-start gap-[10px]">
            <input type="checkbox" name="acceptTerms" defaultChecked={state?.values?.acceptTerms === "on"} className="peer sr-only" />
            <span className="flex size-[18px] shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-white text-transparent peer-checked:border-action peer-checked:bg-action peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action">
              <Check size={13} strokeWidth={3} />
            </span>
            <span className="flex-1 text-[12px] leading-[18px] text-body">
              I agree to the <span className="font-medium text-action">Terms of Service</span> and acknowledge the{" "}
              <span className="font-medium text-action">Privacy Policy</span>.
            </span>
          </label>
          {errors.acceptTerms && (
            <p role="alert" className="text-[12px] leading-[18px] text-danger">
              {errors.acceptTerms}
            </p>
          )}
        </div>

        <FormError message={state?.error} />

        <button
          type="submit"
          disabled={pending}
          className="flex h-[52px] items-center justify-between gap-[14px] rounded-[10px] bg-action px-[20px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-70"
        >
          {pending ? "Creating account…" : "Create Account"}
          <ArrowRight size={19} strokeWidth={1.75} />
        </button>

        <p className="flex items-center justify-center gap-[7px] text-[12px] leading-[18px] text-body">
          <LockKeyhole size={14} strokeWidth={1.75} />
          Your details help us support your care.
        </p>
      </div>
    </form>
  );
}
