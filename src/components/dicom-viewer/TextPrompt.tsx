"use client";

import { useEffect, useRef, useState } from "react";
import { setTextPrompt } from "@/lib/dicom-viewer/viewer/tool-manager";

/** The text box for arrow and text annotations (instead of the browser's prompt()). */
export function TextPrompt() {
  const [request, setRequest] = useState<{ initial: string; label: string; action: string; resolve: (v: string | null) => void } | null>(null);
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setTextPrompt(
      (initial = "", options) =>
        new Promise((resolve) => {
          setValue(initial);
          setRequest({ initial, label: options?.label ?? "Annotation text", action: options?.action ?? "Add", resolve });
        }),
    );
  }, []);
  useEffect(() => {
    if (request) input.current?.focus();
  }, [request]);
  if (!request) return null;
  const finish = (v: string | null) => {
    request.resolve(v);
    setRequest(null);
  };
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50">
      <form
        role="dialog"
        aria-modal="true"
        aria-label={request.label}
        className="w-80 rounded-lg border border-white/10 bg-zinc-900 p-4 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          finish(value.trim());
        }}
      >
        <label className="text-[13px] font-medium text-zinc-100">
          {request.label}
          <input
            ref={input}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={200}
            onKeyDown={(e) => e.key === "Escape" && finish(null)}
            className="mt-2 block w-full rounded-md border border-white/15 bg-black/40 px-2 py-1.5 text-[13px] text-zinc-100"
          />
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => finish(null)} className="rounded-md px-3 py-1.5 text-[13px] text-zinc-300 hover:bg-white/10">
            Cancel
          </button>
          <button type="submit" className="rounded-md bg-teal-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-teal-500">
            {request.action}
          </button>
        </div>
      </form>
    </div>
  );
}
