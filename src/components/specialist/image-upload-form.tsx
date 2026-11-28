"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/ui/field";

const input = "h-[40px] rounded-[8px] border border-line bg-white px-[12px] text-[14px] text-ink";

/** Sends an image to the draft opinion. Used for uploads here and for captures in the viewer. */
export async function uploadOpinionImage(assignmentId: string, file: Blob, title: string, findings: string, filename = "image.png") {
  const form = new FormData();
  form.set("file", file, filename);
  form.set("title", title);
  form.set("findings", findings);
  const response = await fetch(`/api/staff/assignments/${assignmentId}/images`, { method: "POST", body: form });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The image couldn't be saved. Please try again.");
  }
}

/** Adds a picture from the specialist's computer (PNG or JPEG) to the opinion. */
export function ImageUploadForm({ assignmentId }: { assignmentId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-col gap-[10px]"
      onSubmit={async (event) => {
        event.preventDefault();
        const formEl = event.currentTarget;
        const data = new FormData(formEl);
        const file = data.get("file");
        if (!(file instanceof File) || file.size === 0) return setError("Choose an image");
        setBusy(true);
        setError(undefined);
        try {
          await uploadOpinionImage(assignmentId, file, String(data.get("title") ?? ""), String(data.get("findings") ?? ""), file.name);
          formEl.reset();
          router.refresh();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <input name="file" type="file" accept="image/png,image/jpeg" aria-label="Image file" className="text-[13px] text-body" />
      <input name="title" placeholder="Title, e.g. Axial T2, slice 14" aria-label="Image title" maxLength={120} className={input} />
      <textarea name="findings" rows={2} placeholder="Findings (optional)" aria-label="Findings" className="rounded-[8px] border border-line bg-white p-[10px] text-[14px] text-ink" />
      <FormError message={error} />
      <button type="submit" disabled={busy} className="self-start rounded-[8px] border border-line bg-white px-[16px] py-[9px] text-[13px] font-medium text-action hover:bg-subtle disabled:opacity-50">
        {busy ? "Uploading…" : "Add image"}
      </button>
    </form>
  );
}
