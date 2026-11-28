"use client";

import { useActionState } from "react";
import { addExpertAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";

const input = "h-[40px] rounded-[8px] border border-line bg-white px-[12px] text-[14px] text-ink";

export function AddExpertForm({ returnTo }: { returnTo: string }) {
  const [state, action, pending] = useActionState(addExpertAction.bind(null, returnTo), undefined);
  return (
    <form action={action} className="flex flex-col gap-[12px]">
      <div className="grid gap-[10px] sm:grid-cols-2">
        <input name="name" placeholder="Name, e.g. Dr. Anna Petrova" aria-label="Name" required className={input} />
        <input name="specialty" placeholder="Specialty, e.g. Radiology" aria-label="Specialty" required className={input} />
        <input name="subspecialty" placeholder="Subspecialty (optional)" aria-label="Subspecialty" className={input} />
        <input name="position" placeholder="Position (optional)" aria-label="Position" className={input} />
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] leading-[20px] text-action">Specialist added.</p>}
      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-[8px] border border-line bg-white px-[16px] py-[9px] text-[13px] leading-[20px] font-medium text-action hover:bg-subtle disabled:opacity-60"
      >
        {pending ? "Adding…" : "Add specialist"}
      </button>
    </form>
  );
}
