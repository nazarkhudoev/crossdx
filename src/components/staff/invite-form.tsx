"use client";

import { Check, Copy } from "lucide-react";
import { useActionState, useState } from "react";
import { inviteStaffAction } from "@/app/actions";
import { Field, FormError, inputBox, inputText } from "@/components/ui/field";

const select = "h-[44px] rounded-[8px] border border-line bg-white px-[10px] text-[15px] text-ink";

/** Admin: invites a staff member and shows the one-time link to send them. */
export function InviteForm({ experts }: { experts: { id: string; name: string; specialty: string }[] }) {
  const [state, action, pending] = useActionState(inviteStaffAction, undefined);
  const [role, setRole] = useState("case_manager");
  const [linkExisting, setLinkExisting] = useState(false);
  const [copied, setCopied] = useState(false);
  const v = state?.values ?? {};

  return (
    <div className="flex flex-col gap-[16px]">
      {state?.link && (
        <div className="flex flex-col gap-[10px] rounded-[10px] border border-teal/30 bg-teal-surface p-[16px]">
          <p className="text-[14px] leading-[21px] text-ink">
            Invitation created. Send this link to <strong className="font-medium">{state.email}</strong>. It works once and expires in 7 days; it won&apos;t be shown again.
          </p>
          <div className="flex flex-wrap items-center gap-[8px]">
            <code className="min-w-0 flex-1 rounded-[6px] bg-white px-[10px] py-[8px] text-[12px] break-all text-ink">{state.link}</code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(state.link!).catch(() => undefined);
                setCopied(true);
              }}
              className="flex h-[36px] items-center gap-[6px] rounded-[8px] border border-line bg-white px-[12px] text-[13px] text-action hover:bg-subtle"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      )}
      <form action={action} onSubmit={() => setCopied(false)} className="flex flex-col gap-[14px]">
        <div className="grid gap-[14px] sm:grid-cols-2">
          <Field label="Name" htmlFor="invite-name">
            <div className={inputBox()}>
              <input id="invite-name" name="name" required defaultValue={v.name} className={inputText} />
            </div>
          </Field>
          <Field label="Email" htmlFor="invite-email">
            <div className={inputBox()}>
              <input id="invite-email" name="email" type="email" required defaultValue={v.email} className={inputText} />
            </div>
          </Field>
        </div>
        <Field label="Role" htmlFor="invite-role">
          <select id="invite-role" name="role" value={role} onChange={(e) => setRole(e.target.value)} className={select}>
            <option value="case_manager">Case manager: requests, cases, final reports, cancellations</option>
            <option value="specialist">Specialist: reviews assigned cases and writes opinions</option>
            <option value="admin">Admin: everything, plus staff and the access log</option>
          </select>
        </Field>
        {role === "specialist" && (
          <fieldset className="flex flex-col gap-[12px] rounded-[10px] bg-subtle p-[16px]">
            <legend className="sr-only">Specialist profile</legend>
            {experts.length > 0 && (
              <div className="flex flex-wrap gap-[16px] text-[14px] text-ink">
                <label className="flex items-center gap-[8px]">
                  <input type="radio" checked={!linkExisting} onChange={() => setLinkExisting(false)} className="accent-[var(--color-action)]" /> New specialist profile
                </label>
                <label className="flex items-center gap-[8px]">
                  <input type="radio" checked={linkExisting} onChange={() => setLinkExisting(true)} className="accent-[var(--color-action)]" /> A specialist already on the list
                </label>
              </div>
            )}
            {linkExisting ? (
              <select name="expertId" aria-label="Specialist" required className={select}>
                {experts.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.specialty}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid gap-[10px] sm:grid-cols-3">
                <input name="specialty" required placeholder="Specialty, e.g. Radiology" aria-label="Specialty" defaultValue={v.specialty} className={select} />
                <input name="subspecialty" placeholder="Subspecialty (optional)" aria-label="Subspecialty" defaultValue={v.subspecialty} className={select} />
                <input name="position" placeholder="Position (optional)" aria-label="Position" defaultValue={v.position} className={select} />
              </div>
            )}
          </fieldset>
        )}
        <FormError message={state?.error} />
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-[8px] bg-action px-[18px] py-[10px] text-[14px] font-medium text-white hover:bg-action-hover disabled:opacity-60"
        >
          {pending ? "Creating…" : "Create invitation"}
        </button>
      </form>
    </div>
  );
}
