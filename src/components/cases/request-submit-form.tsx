"use client";

import Link from "next/link";
import { useActionState } from "react";
import { submitCaseRequestAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";

export function RequestSubmitForm({ caseId }: { caseId: string }) {
  const [state, action, pending] = useActionState(submitCaseRequestAction.bind(null, caseId), undefined);
  return (
    <form action={action} className="flex w-full flex-col gap-[16px]">
      <FormError message={state?.error} />
      <div className="flex justify-end gap-[12px]">
        <Link
          href={`/cases/${caseId}/questions`}
          className="flex h-[48px] w-[100px] items-center justify-center rounded-[8px] border border-line bg-white text-[14px] leading-[20px] font-medium text-teal-heading hover:bg-subtle"
        >
          Back
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="flex h-[48px] w-[212px] items-center justify-center rounded-[8px] border border-line bg-action text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-60"
        >
          {pending ? "Submitting…" : "Submit"}
        </button>
      </div>
    </form>
  );
}
