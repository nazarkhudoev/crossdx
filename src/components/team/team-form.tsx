"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormError } from "@/components/ui/field";
import type { FormState } from "@/lib/validation";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** Buttons: one per intent; the clicked one's value is sent as "intent". */
  buttons: { label: string; pendingLabel?: string; intent?: string; variant?: "primary" | "secondary" | "danger"; disabled?: boolean }[];
  children?: React.ReactNode;
  className?: string;
  success?: string;
  /** Empty the fields once the change is made, e.g. after sending a question. */
  resetOnSuccess?: boolean;
};

const styles = {
  primary: "bg-action text-white hover:bg-action-hover",
  secondary: "border border-line bg-white text-action hover:bg-subtle",
  danger: "border border-[#f1c9c4] bg-white text-danger hover:bg-[#fdf3f2]",
} as const;

/** A small form for one team change; a refused change shows its reason next to the buttons. */
export function TeamForm({ action, buttons, children, className = "", success, resetOnSuccess = false }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) formRef.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={formRef}
      // Submitted by hand so what was typed stays if the change is refused.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
      className={`flex flex-col gap-[12px] ${className}`}
    >
      {children}
      <FormError message={state?.error} />
      {success && state?.ok && <p className="text-[13px] leading-[20px] text-action">{success}</p>}
      <div className="flex flex-wrap items-center gap-[10px]">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="submit"
            name="intent"
            value={b.intent ?? ""}
            disabled={pending || b.disabled}
            className={`flex h-[40px] items-center justify-center rounded-[8px] px-[16px] text-[13px] leading-[20px] font-medium disabled:opacity-50 ${styles[b.variant ?? "primary"]}`}
          >
            {pending ? (b.pendingLabel ?? "Saving…") : b.label}
          </button>
        ))}
      </div>
    </form>
  );
}
