"use client";

import { useState } from "react";
import { Download, Eye, EyeOff, Trash2 } from "lucide-react";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { assignSeries } from "@/lib/dicom-viewer/viewer/actions";
import { measurementsCsv, removeAllMeasurements, removeMeasurement, selectMeasurement, setAllVisible, setMeasurementVisible } from "@/lib/dicom-viewer/viewer/measurements";
import { download } from "@/lib/dicom-viewer/viewer/export";
import { jumpToIndex } from "@/lib/dicom-viewer/viewer/viewport-manager";
import type { MeasurementRow } from "@/lib/dicom-viewer/types/annotation";
import { cx } from "./ui";

function seriesName(key: string | null) {
  const s = key ? viewer.get().series[key] : undefined;
  return s ? [s.seriesNumber !== null ? `Se ${s.seriesNumber}` : null, s.seriesDescription].filter(Boolean).join(" ") || "Series" : "";
}

export function exportMeasurements(kind: "csv" | "json") {
  const rows = viewer.get().measurements;
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  if (kind === "csv") download(new Blob([measurementsCsv(rows, seriesName)], { type: "text/csv" }), `measurements-${stamp}.csv`);
  else {
    const data = rows.map((r) => ({ ...r, series: seriesName(r.seriesKey), image: r.sliceIndex === null ? null : r.sliceIndex + 1 }));
    download(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), measurements: data }, null, 2)], { type: "application/json" }), `measurements-${stamp}.json`);
  }
}

function goTo(row: MeasurementRow) {
  const s = viewer.get();
  if (s.mode === "standard" && row.seriesKey && row.sliceIndex !== null) {
    const active = s.cells.find((c) => c.viewportId === s.activeViewportId);
    const showing = s.cells.find((c) => c.seriesKey === row.seriesKey && s.cells.indexOf(c) < 9);
    const target = active?.seriesKey === row.seriesKey ? active.viewportId : (showing?.viewportId ?? s.activeViewportId);
    if (s.cells.find((c) => c.viewportId === target)?.seriesKey !== row.seriesKey) assignSeries(target, row.seriesKey);
    viewer.set({ activeViewportId: target });
    setTimeout(() => jumpToIndex(target, row.sliceIndex!), 150);
  }
  selectMeasurement(row.annotationUID);
}

export function MeasurementPanel() {
  const rows = viewer.use((s) => s.measurements);
  const [confirming, setConfirming] = useState(false);
  if (!rows.length)
    return (
      <p className="p-4 text-center text-xs text-zinc-500">
        No measurements yet. Choose a measurement tool in the toolbar and draw on an image. Drag a handle to edit a measurement.
      </p>
    );
  const allHidden = rows.every((r) => !r.visible);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-white/10 px-2 py-1.5 text-[11px]">
        <button type="button" onClick={() => setAllVisible(allHidden)} className="rounded px-1.5 py-1 text-zinc-300 hover:bg-white/10">
          {allHidden ? "Show all" : "Hide all"}
        </button>
        <button type="button" onClick={() => exportMeasurements("csv")} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-zinc-300 hover:bg-white/10">
          <Download className="size-3" /> CSV
        </button>
        <button type="button" onClick={() => exportMeasurements("json")} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-zinc-300 hover:bg-white/10">
          <Download className="size-3" /> JSON
        </button>
        {confirming ? (
          <span className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => (removeAllMeasurements(), setConfirming(false))} className="rounded bg-red-500/20 px-1.5 py-1 text-red-100 hover:bg-red-500/30">
              Delete {rows.length}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="rounded px-1.5 py-1 text-zinc-300 hover:bg-white/10">
              Keep
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="ml-auto rounded px-1.5 py-1 text-red-300 hover:bg-red-500/15">
            Delete all
          </button>
        )}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto" aria-label="Measurements">
        {rows.map((r) => (
          <li key={r.annotationUID} className={cx("flex items-start gap-1 border-b border-white/5 px-2 py-1.5", !r.visible && "opacity-50")}>
            <button type="button" onClick={() => goTo(r)} className="min-w-0 flex-1 rounded px-1 py-0.5 text-left hover:bg-white/5" title="Go to this measurement">
              <span className="block text-[12px] text-zinc-100">{r.label}</span>
              <span className="block text-[11.5px] text-teal-100 tabular-nums">{r.summary}</span>
              <span className="block truncate text-[10.5px] text-zinc-500">
                {seriesName(r.seriesKey)}
                {r.sliceIndex !== null && ` · image ${r.sliceIndex + 1}`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMeasurementVisible(r.annotationUID, !r.visible)}
              className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              title={r.visible ? "Hide" : "Show"}
              aria-label={`${r.visible ? "Hide" : "Show"} ${r.label}`}
            >
              {r.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => removeMeasurement(r.annotationUID)}
              className="rounded p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-200"
              title="Delete"
              aria-label={`Delete ${r.label}`}
            >
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

