"use client";

import { startTransition, useActionState, useState } from "react";
import { saveOpinionAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";

const area = "w-full rounded-[8px] border border-line bg-white p-[12px] text-[15px] leading-[22px] text-ink";

/** The specialist's opinion: saved as a draft, then submitted to the CrossDx team once. */
export function OpinionEditor({ assignmentId, summary, notes, imageCount }: { assignmentId: string; summary: string; notes: string; imageCount: number }) {
  const [state, action, pending] = useActionState(saveOpinionAction.bind(null, assignmentId), undefined);
  const [text, setText] = useState({ summary, notes });
  const [confirming, setConfirming] = useState(false);
  const [dirty, setDirty] = useState(false);

  const send = (intent: "save" | "submit") => {
    const data = new FormData();
    data.set("summary", text.summary);
    data.set("notes", text.notes);
    data.set("intent", intent);
    setDirty(false);
    setConfirming(false);
    startTransition(() => action(data));
  };

  return (
    <div className="flex flex-col gap-[14px]">
      <label className="flex flex-col gap-[6px]">
        <span className="text-[14px] leading-[20px] font-medium text-ink">Opinion</span>
        <span className="text-[12px] leading-[18px] text-muted">Your findings and answers to the patient&apos;s questions. The CrossDx team consolidates every specialist&apos;s opinion into the final report.</span>
        <textarea
          name="summary"
          rows={9}
          maxLength={20000}
          value={text.summary}
          onChange={(e) => {
            setText({ ...text, summary: e.target.value });
            setDirty(true);
          }}
          className={area}
        />
      </label>
      <label className="flex flex-col gap-[6px]">
        <span className="text-[14px] leading-[20px] font-medium text-ink">Additional notes (optional)</span>
        <textarea
          name="notes"
          rows={4}
          maxLength={20000}
          value={text.notes}
          onChange={(e) => {
            setText({ ...text, notes: e.target.value });
            setDirty(true);
          }}
          className={area}
        />
      </label>
      <FormError message={state?.error} />
      {state?.ok && !dirty && !pending && <p className="text-[13px] leading-[20px] text-action">Draft saved.</p>}
      {confirming ? (
        <div className="flex flex-col gap-[10px] rounded-[10px] border border-line bg-teal-surface p-[16px]">
          <p className="text-[14px] leading-[21px] text-ink">
            Submit your opinion{imageCount > 0 ? ` with ${imageCount} image${imageCount === 1 ? "" : "s"}` : ""}? You can&apos;t change it afterwards.
          </p>
          <div className="flex gap-[10px]">
            <button type="button" onClick={() => send("submit")} disabled={pending} className="h-[40px] rounded-[8px] bg-action px-[16px] text-[13px] font-medium text-white hover:bg-action-hover disabled:opacity-50">
              Yes, submit
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="h-[40px] rounded-[8px] border border-line bg-white px-[16px] text-[13px] font-medium text-action hover:bg-subtle">
              Keep editing
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-[10px]">
          <button type="button" onClick={() => send("save")} disabled={pending} className="h-[40px] rounded-[8px] border border-line bg-white px-[16px] text-[13px] font-medium text-action hover:bg-subtle disabled:opacity-50">
            {pending ? "Saving…" : "Save draft"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={pending || !text.summary.trim()}
            className="h-[40px] rounded-[8px] bg-action px-[16px] text-[13px] font-medium text-white hover:bg-action-hover disabled:opacity-50"
          >
            Submit opinion
          </button>
        </div>
      )}
    </div>
  );
}
