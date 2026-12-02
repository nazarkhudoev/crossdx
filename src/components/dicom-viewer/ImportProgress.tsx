"use client";

import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { formatBytes } from "./ui";

export function ImportProgress() {
  const p = viewer.use((s) => s.importing);
  const d = viewer.use((s) => s.downloading);
  if (d)
    return (
      <div className="shrink-0 border-b border-white/10 px-3 py-2 text-[11px] text-zinc-300" role="status">
        <div className="flex justify-between">
          <span>Loading images…</span>
          <span className="tabular-nums">
            {d.done} / {d.total} · {formatBytes(d.bytes)}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10">
          <div className="h-full bg-teal-400 transition-[width]" style={{ width: `${(d.done / Math.max(1, d.total)) * 100}%` }} />
        </div>
      </div>
    );
  if (!p || p.done) return null;
  const pct = p.total ? Math.round((p.processed / p.total) * 100) : 0;
  const seconds = (Date.now() - p.startedAt) / 1000;
  return (
    <div className="shrink-0 border-b border-white/10 px-3 py-2 text-[11px] text-zinc-300" role="status" aria-live="polite">
      <div className="flex justify-between">
        <span>Reading files…</span>
        <span className="tabular-nums">
          {p.processed} / {p.total}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-teal-400 transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 text-zinc-500">
        {p.imported} images · {p.failed} skipped · {formatBytes(p.bytes)}
        {seconds > 1 && ` · ${formatBytes(p.bytes / seconds)}/s`}
      </div>
    </div>
  );
}
