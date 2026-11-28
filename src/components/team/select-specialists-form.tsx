"use client";

import { startTransition, useActionState, useState } from "react";
import { chooseSpecialistsAction } from "@/app/actions";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";

type Expert = { id: string; name: string; specialty: string; subspecialty: string | null; position: string | null; hasAccount?: boolean };
type Choice = { label: string; kind: "radiology" | "clinical" };

const isRadiology = (e: Expert) => /radiolog/i.test(e.specialty);

export function SelectSpecialistsForm({ caseId, experts, defaultFee }: { caseId: string; experts: Expert[]; defaultFee: string }) {
  const [state, action, pending] = useActionState(chooseSpecialistsAction.bind(null, caseId), undefined);
  const [chosen, setChosen] = useState<Record<string, Choice>>({});
  const [fee, setFee] = useState(defaultFee);
  const [feeEdited, setFeeEdited] = useState(false);
  const feeError = feeEdited ? undefined : state?.fieldErrors?.fee;

  const toggle = (e: Expert) =>
    setChosen((current) => {
      const next = { ...current };
      if (next[e.id]) delete next[e.id];
      else next[e.id] = { label: isRadiology(e) ? "Radiologist" : e.specialty, kind: isRadiology(e) ? "radiology" : "clinical" };
      return next;
    });
  const update = (id: string, patch: Partial<Choice>) =>
    setChosen((current) => ({ ...current, [id]: { ...current[id]!, ...patch } }));
  const count = Object.keys(chosen).length;

  return (
    <form
      // Submitted by hand so a rejected choice keeps what the team ticked and typed.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setFeeEdited(false);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-[20px]"
    >
      {experts.length === 0 ? (
        <p className="text-[13px] leading-[20px] text-body">Add a specialist below to choose from.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[12px] border border-line">
          {experts.map((e) => {
            const choice = chosen[e.id];
            return (
              <li key={e.id} className="flex flex-col gap-[12px] p-[16px]">
                <label className="flex cursor-pointer items-start gap-[12px]">
                  <input
                    type="checkbox"
                    name="expert"
                    value={e.id}
                    checked={Boolean(choice)}
                    onChange={() => toggle(e)}
                    className="mt-[3px] size-[18px] accent-[var(--color-action)]"
                  />
                  <span className="flex flex-col gap-[2px]">
                    <span className="text-[15px] leading-[22px] font-semibold text-ink">{e.name}</span>
                    <span className="text-[13px] leading-[20px] text-body">
                      {[e.specialty, e.subspecialty, e.position].filter(Boolean).join(" · ")}
                    </span>
                    {e.hasAccount === false && (
                      <span className="text-[12px] leading-[18px] text-[#926b27]">No CrossDx account yet: they can&apos;t sign in to write an opinion until an admin invites them.</span>
                    )}
                  </span>
                </label>
                {choice && (
                  <div className="ml-[30px] flex flex-wrap gap-[12px]">
                    <label className="flex flex-col gap-[4px] text-[12px] leading-[18px] text-muted">
                      Role shown to the patient
                      <input
                        name={`label:${e.id}`}
                        value={choice.label}
                        onChange={(ev) => update(e.id, { label: ev.target.value })}
                        maxLength={60}
                        className="h-[40px] w-[240px] rounded-[8px] border border-line px-[12px] text-[14px] text-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-[4px] text-[12px] leading-[18px] text-muted">
                      Report type
                      <select
                        name={`kind:${e.id}`}
                        value={choice.kind}
                        onChange={(ev) => update(e.id, { kind: ev.target.value === "radiology" ? "radiology" : "clinical" })}
                        className="h-[40px] w-[200px] rounded-[8px] border border-line bg-white px-[10px] text-[14px] text-ink"
                      >
                        <option value="radiology">Radiology (images)</option>
                        <option value="clinical">Clinical</option>
                      </select>
                    </label>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Field label="Fee for the patient (USD)" htmlFor="fee" error={feeError} className="max-w-[240px]">
        <div className={inputBox(feeError)}>
          <span className="text-[15px] text-body">$</span>
          <input id="fee" name="fee" inputMode="decimal" value={fee} onChange={(ev) => {
              setFee(ev.target.value);
              setFeeEdited(true);
            }} className={inputText} />
        </div>
      </Field>

      <FormError message={state?.error} />
      <div className="flex flex-wrap items-center gap-[16px]">
        <button
          type="submit"
          disabled={pending || count === 0}
          className="flex h-[48px] items-center justify-center rounded-[8px] bg-action px-[24px] text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-50"
        >
          {pending ? "Sending…" : `Send ${count === 1 ? "1 specialist" : `${count} specialists`} to the patient`}
        </button>
        <p className="text-[13px] leading-[20px] text-body">This issues the invoice and notifies the patient by SMS and in the portal.</p>
      </div>
    </form>
  );
}
