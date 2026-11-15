"use client";

import { ChevronDown } from "lucide-react";
import { useActionState } from "react";
import { updateRecordAction } from "@/app/actions";
import { Button, LinkButton } from "@/components/ui/button";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";
import { CATEGORY_LABELS, RECORD_CATEGORIES, type RecordCategory } from "@/lib/domain/records";

type Props = {
  recordId: string;
  values: { title: string; category: RecordCategory; documentDate: string; facility: string; doctor: string };
};

export function RecordEditForm({ recordId, values }: Props) {
  const [state, action, pending] = useActionState(updateRecordAction.bind(null, recordId), undefined);
  const errors = state?.fieldErrors ?? {};
  const v = { ...values, ...state?.values };
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="flex w-full flex-col gap-[18px] rounded-[12px] border border-line-strong bg-white p-[24px]" noValidate>
      <h2 className="text-[16px] font-semibold text-ink">Edit record details</h2>
      <Field label="Title" htmlFor="title" error={errors.title}>
        <div className={inputBox(errors.title)}>
          <input id="title" name="title" defaultValue={v.title} maxLength={160} className={inputText} />
        </div>
      </Field>
      <Field label="Document type" htmlFor="category" error={errors.category}>
        <div className={inputBox(errors.category)}>
          <select id="category" name="category" defaultValue={v.category} className={inputText}>
            {RECORD_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {CATEGORY_LABELS[value].record}
              </option>
            ))}
          </select>
          <ChevronDown size={20} strokeWidth={1.75} className="pointer-events-none shrink-0 text-ink" />
        </div>
      </Field>
      <Field label="Document date" htmlFor="documentDate" error={errors.documentDate}>
        <div className={inputBox(errors.documentDate)}>
          <input id="documentDate" name="documentDate" type="date" defaultValue={v.documentDate} max={today} className={inputText} />
        </div>
      </Field>
      <Field label="Facility" htmlFor="facility" error={errors.facility}>
        <div className={inputBox(errors.facility)}>
          <input id="facility" name="facility" defaultValue={v.facility} placeholder="City Medical Center" maxLength={160} className={inputText} />
        </div>
      </Field>
      <Field label="Doctor" htmlFor="doctor" error={errors.doctor}>
        <div className={inputBox(errors.doctor)}>
          <input id="doctor" name="doctor" defaultValue={v.doctor} placeholder="Dr. Ali M." maxLength={160} className={inputText} />
        </div>
      </Field>
      <FormError message={state?.error} />
      <div className="flex gap-[10px]">
        <LinkButton href={`/portal/records/${recordId}`} variant="secondary">
          Cancel
        </LinkButton>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
