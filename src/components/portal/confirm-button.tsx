"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  /** A Server Action already bound to its arguments. */
  action: () => Promise<void>;
  label: string;
  confirmLabel: string;
  pendingLabel: string;
};

/** A destructive button that asks for a second click instead of acting at once. */
export function ConfirmButton({ action, label, confirmLabel, pendingLabel }: Props) {
  const [armed, setArmed] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!armed) {
    return (
      <Button type="button" variant="danger" onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className="flex items-center gap-[8px]">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => setArmed(false)}>
        Cancel
      </Button>
      <Button type="button" variant="danger" disabled={pending} onClick={() => startTransition(() => action())}>
        {pending ? pendingLabel : confirmLabel}
      </Button>
    </span>
  );
}
