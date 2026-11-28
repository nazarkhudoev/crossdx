"use client";

import { useActionState } from "react";
import { staffSignInAction } from "@/app/actions";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";

export function StaffSignInForm() {
  const [state, action, pending] = useActionState(staffSignInAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <Field label="Email" htmlFor="email">
        <div className={inputBox()}>
          <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.values?.email} className={inputText} />
        </div>
      </Field>
      <Field label="Password" htmlFor="password">
        <div className={inputBox()}>
          <input id="password" name="password" type="password" autoComplete="current-password" required className={inputText} />
        </div>
      </Field>
      <FormError message={state?.error} />
      <button
        type="submit"
        disabled={pending}
        className="flex h-[48px] items-center justify-center rounded-[8px] bg-action text-[15px] leading-[22px] font-medium text-white hover:bg-action-hover disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
