"use client";

import { useActionState } from "react";
import { answerExpertQuestionAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";

export function AnswerForm({ caseId, questionId }: { caseId: string; questionId: string }) {
  const [state, action, pending] = useActionState(answerExpertQuestionAction.bind(null, caseId, questionId), undefined);
  return (
    <form action={action} className="flex flex-col gap-[10px]">
      <label htmlFor={`answer-${questionId}`} className="sr-only">
        Your answer
      </label>
      <textarea
        id={`answer-${questionId}`}
        name="answer"
        required
        maxLength={5000}
        defaultValue={state?.values?.answer}
        placeholder="Write your answer"
        className="h-[96px] resize-y rounded-[8px] border border-line-strong bg-white px-[14px] py-[12px] text-[14px] leading-[20px] text-ink outline-none focus:border-[1.5px] focus:border-action"
      />
      <FormError message={state?.error} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Sending…" : "Send answer"}
      </Button>
    </form>
  );
}
