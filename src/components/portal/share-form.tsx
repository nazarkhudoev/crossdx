"use client";

import { Check, ChevronDown } from "lucide-react";
import { useActionState } from "react";
import { createShareAction } from "@/app/actions";
import { Button, LinkButton } from "@/components/ui/button";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";
import { CATEGORY_LABELS, type RecordCategory } from "@/lib/domain/records";
import { SHARE_DURATIONS_DAYS } from "@/lib/domain/shares";

type RecordOption = { id: string; title: string; category: RecordCategory; date: string };

export function ShareForm({ records }: { records: RecordOption[] }) {
  const [state, action, pending] = useActionState(createShareAction, undefined);
  const errors = state?.fieldErrors ?? {};
  const v = state?.values ?? {};
  const checked = new Set((v.recordIds ?? "").split(","));

  return (
    <form action={action} className="flex w-full max-w-[704px] flex-col gap-[24px]" noValidate>
      <div className="flex flex-col gap-[16px] sm:flex-row">
        <Field label="Recipient name" htmlFor="recipientName" error={errors.recipientName} className="flex-1">
          <div className={inputBox(errors.recipientName)}>
            <input id="recipientName" name="recipientName" defaultValue={v.recipientName} placeholder="Dr. Wei Chen" maxLength={120} className={inputText} />
          </div>
        </Field>
        <Field label="Recipient email (optional)" htmlFor="recipientEmail" error={errors.recipientEmail} className="flex-1">
          <div className={inputBox(errors.recipientEmail)}>
            <input id="recipientEmail" name="recipientEmail" defaultValue={v.recipientEmail} type="email" placeholder="doctor@clinic.com" className={inputText} />
          </div>
        </Field>
      </div>

      <Field label="Share for" htmlFor="durationDays" error={errors.durationDays}>
        <div className={inputBox(errors.durationDays)}>
          <select id="durationDays" name="durationDays" defaultValue={v.durationDays ?? SHARE_DURATIONS_DAYS[0]} className={inputText}>
            {SHARE_DURATIONS_DAYS.map((days) => (
              <option key={days} value={days}>
                {days} days
              </option>
            ))}
          </select>
          <ChevronDown size={20} strokeWidth={1.75} className="pointer-events-none shrink-0 text-ink" />
        </div>
      </Field>

      <fieldset className="flex flex-col gap-[8px]">
        <legend className="mb-[8px] text-[14px] leading-[20px] font-medium text-ink">Records to share</legend>
        <ul className="flex max-h-[360px] flex-col overflow-y-auto rounded-[12px] border border-line bg-white">
          {records.map((record, index) => (
            <li key={record.id} className={index > 0 ? "border-t border-line" : ""}>
              <label className="flex cursor-pointer items-center gap-[12px] px-[16px] py-[14px] hover:bg-subtle/60">
                <input type="checkbox" name="recordIds" value={record.id} defaultChecked={checked.has(record.id)} className="peer sr-only" />
                <span className="flex size-[20px] shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-white text-transparent peer-checked:border-action peer-checked:bg-action peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action">
                  <Check size={14} strokeWidth={3} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <span className="truncate text-[14px] leading-[20px] font-medium text-ink">{record.title}</span>
                  <span className="text-[12px] leading-[18px] text-muted">{CATEGORY_LABELS[record.category].record}</span>
                </span>
                <span className="shrink-0 text-[12px] leading-[18px] text-muted">{record.date}</span>
              </label>
            </li>
          ))}
        </ul>
        {errors.recordIds && (
          <p role="alert" className="text-[12px] leading-[18px] text-danger">
            {errors.recordIds}
          </p>
        )}
      </fieldset>

      <FormError message={state?.error} />

      <div className="flex gap-[12px]">
        <LinkButton href="/portal/sharing" variant="secondary" size="lg">
          Cancel
        </LinkButton>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Sharing…" : "Share records"}
        </Button>
      </div>
    </form>
  );
}
