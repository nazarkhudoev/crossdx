"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useActionState, useState } from "react";
import { saveCaseQuestionsAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";
import { MAX_CASE_QUESTIONS } from "@/lib/domain/cases";

type Props = { caseId: string; reason: string; questions: string[] };

export function QuestionsForm({ caseId, reason, questions: initial }: Props) {
  const [state, action, pending] = useActionState(saveCaseQuestionsAction.bind(null, caseId), undefined);
  const restored = state?.values?.questions?.split("\u0000");
  const [questions, setQuestions] = useState<string[]>(restored ?? (initial.length > 0 ? initial : [""]));
  const [edited, setEdited] = useState(false);
  const errors = edited ? {} : (state?.fieldErrors ?? {});

  return (
    <form action={action} onSubmit={() => setEdited(false)} onChange={() => setEdited(true)} className="flex w-full flex-col gap-[24px]" noValidate>
      <div className="flex flex-col gap-[10px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading">Questions</h1>
        <label htmlFor="reason" className="text-[15px] leading-[22px] text-body">
          Reason for Second Opinion
        </label>
      </div>

      <div className="flex flex-col gap-[6px]">
        <textarea
          id="reason"
          name="reason"
          defaultValue={state?.values?.reason ?? reason}
          maxLength={5000}
          placeholder="Describe your situation and what you'd like the experts to look at."
          aria-invalid={Boolean(errors.reason)}
          className={`h-[200px] w-full resize-y rounded-[12px] border bg-[#e5ebe7] px-[16px] py-[14px] text-[15px] leading-[22px] text-ink outline-none focus:border-[1.5px] focus:bg-white ${
            errors.reason ? "border-danger" : "border-teal"
          }`}
        />
        {errors.reason && (
          <p role="alert" className="text-[12px] leading-[18px] text-danger">
            {errors.reason}
          </p>
        )}
      </div>

      {questions.map((question, index) => (
        <div key={index} className="flex flex-col gap-[4px]">
          <div className="flex items-center justify-between">
            <label htmlFor={`question-${index}`} className="text-[13px] leading-[20px] font-medium text-body">
              Question {index + 1}
            </label>
            {questions.length > 1 && (
              <button
                type="button"
                aria-label={`Remove question ${index + 1}`}
                onClick={() => setQuestions((q) => q.filter((_, i) => i !== index))}
                className="rounded-[4px] p-[2px] text-muted hover:bg-subtle hover:text-ink"
              >
                <X size={15} strokeWidth={1.75} />
              </button>
            )}
          </div>
          <input
            id={`question-${index}`}
            name="questions"
            value={question}
            maxLength={1000}
            placeholder="For example: Do I need surgery?"
            onChange={(e) => setQuestions((q) => q.map((v, i) => (i === index ? e.target.value : v)))}
            className="h-[48px] w-full rounded-[12px] border border-teal bg-teal-surface px-[16px] text-[15px] leading-[22px] text-ink outline-none focus:border-[1.5px] focus:bg-white"
          />
        </div>
      ))}
      {errors.questions && (
        <p role="alert" className="-mt-[12px] text-[12px] leading-[18px] text-danger">
          {errors.questions}
        </p>
      )}

      {questions.length < MAX_CASE_QUESTIONS && (
        <button
          type="button"
          onClick={() => {
            setQuestions((q) => [...q, ""]);
            setTimeout(() => document.getElementById(`question-${questions.length}`)?.focus());
          }}
          className="self-start text-[13px] leading-[20px] font-medium text-teal-heading hover:underline"
        >
          + Add question
        </button>
      )}

      <FormError message={state?.error} />

      <div className="flex justify-end gap-[12px]">
        <Link
          href={`/cases/${caseId}/scans`}
          className="flex h-[48px] w-[100px] items-center justify-center rounded-[8px] border border-line bg-white text-[14px] leading-[20px] font-medium text-teal-heading hover:bg-subtle"
        >
          Back
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="flex h-[48px] w-[212px] items-center justify-center rounded-[8px] border border-line bg-action text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-60"
        >
          {pending ? "Saving…" : "Continue"}
        </button>
      </div>
    </form>
  );
}
