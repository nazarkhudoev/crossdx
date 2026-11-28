"use client";

import { X } from "lucide-react";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { SHORTCUTS } from "@/lib/dicom-viewer/viewer/keyboard-shortcuts";

export function ShortcutHelp() {
  const open = viewer.use((s) => s.showHelp);
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => viewer.set({ showHelp: false })}>
      <div role="dialog" aria-modal="true" aria-labelledby="dv-help-title" className="w-[440px] max-w-[92vw] rounded-lg border border-white/10 bg-zinc-900 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 id="dv-help-title" className="text-sm font-semibold text-zinc-100">
            Keyboard and mouse
          </h2>
          <button type="button" onClick={() => viewer.set({ showHelp: false })} className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="contents">
              <dt className="font-mono text-[11.5px] whitespace-nowrap text-teal-200">{s.keys}</dt>
              <dd className="text-zinc-300">{s.action}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-zinc-500">Shortcuts are ignored while you type in a field. The left mouse button uses the tool selected in the toolbar.</p>
      </div>
    </div>
  );
}
