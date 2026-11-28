"use client";

import { useActionState } from "react";
import { acceptInvitationAction } from "@/app/actions";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";

export function AcceptInvitationForm({ token, minLength }: { token: string; minLength: number }) {
  const [state, action, pending] = useActionState(acceptInvitationAction.bind(null, token), undefined);
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <Field label="Password" htmlFor="password" error={state?.fieldErrors?.password}>
        <div className={inputBox(state?.fieldErrors?.password)}>
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={minLength} maxLength={128} className={inputText} />
        </div>
      </Field>
      <Field label="Repeat password" htmlFor="confirm" error={state?.fieldErrors?.confirm}>
        <div className={inputBox(state?.fieldErrors?.confirm)}>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className={inputText} />
        </div>
      </Field>
      <p className="-mt-[6px] text-[12px] leading-[18px] text-muted">At least {minLength} characters.</p>
      <FormError message={state?.error} />
      <button
        type="submit"
        disabled={pending}
        className="flex h-[48px] items-center justify-center rounded-[8px] bg-action text-[15px] leading-[22px] font-medium text-white hover:bg-action-hover disabled:opacity-60"
      >
        {pending ? "Setting up…" : "Set password and sign in"}
      </button>
    </form>
  );
}
