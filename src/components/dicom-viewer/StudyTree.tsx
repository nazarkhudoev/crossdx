"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import type { Study } from "@/lib/dicom-viewer/types/study";
import { openSeries } from "@/lib/dicom-viewer/viewer/actions";
import { SERIES_DRAG_TYPE } from "./DicomViewport";
import { SeriesThumbnail } from "./SeriesThumbnail";
import { cx, formatDate, formatName } from "./ui";

export function StudyTree({ study }: { study: Study }) {
  const [open, setOpen] = useState(true);
  const shown = viewer.use((s) => {
    if (s.mode !== "standard") return s.volumeSeriesKey ?? "";
    return s.cells.find((c) => c.viewportId === s.activeViewportId)?.seriesKey ?? "";
  });
  const elsewhere = viewer.use((s) => s.cells.map((c) => c.seriesKey ?? "").join("|"));
  return (
    <section className="border-b border-white/10" aria-label={`Study ${study.studyDescription ?? ""}`}>
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-1.5 px-2 py-2 text-left hover:bg-white/5" aria-expanded={open}>
        {open ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-zinc-400" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-zinc-400" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-zinc-100">{formatName(study.patientName) ?? "Unnamed patient"}</span>
          <span className="block truncate text-[11px] text-zinc-400">
            {[study.patientId ? `ID ${study.patientId}` : null, formatDate(study.studyDate)].filter(Boolean).join(" · ") || "No study date"}
          </span>
          <span className="block truncate text-[11px] text-zinc-300">{study.studyDescription ?? "No description"}</span>
          <span className="mt-0.5 block text-[11px] text-zinc-500">
            {study.modalities.join(", ") || "—"} · {study.series.length} series · {study.imageCount} images
          </span>
        </span>
      </button>
      {open && (
        <ul className="pb-1">
          {study.series.map((s) => {
            const selected = shown === s.key;
            const inView = !selected && elsewhere.split("|").includes(s.key);
            return (
              <li key={s.key}>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(SERIES_DRAG_TYPE, s.key);
                    e.dataTransfer.effectAllowed = "copy";
                  }}
                  onClick={() => openSeries(s.key)}
                  data-series-key={s.key}
                  aria-current={selected || undefined}
                  className={cx(
                    "flex w-full items-center gap-2 py-1.5 pr-2 pl-3 text-left",
                    selected ? "bg-teal-500/15 ring-1 ring-teal-400/40 ring-inset" : "hover:bg-white/5",
                  )}
                  title="Click to show in the active viewport, or drag into any viewport"
                >
                  <SeriesThumbnail series={s} />
                  <span className="min-w-0 flex-1">
                    <span className={cx("block truncate text-[12px]", selected ? "text-teal-100" : "text-zinc-200")}>
                      {s.seriesDescription || "No description"}
                    </span>
                    <span className="block truncate text-[11px] text-zinc-400">
                      {[s.modality, s.seriesNumber !== null ? `Se ${s.seriesNumber}` : null, s.orientation].filter(Boolean).join(" · ")}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-zinc-500">
                      <Layers className="size-3" />
                      {s.imageIds.length} {s.isMultiFrame ? "frames" : s.imageIds.length === 1 ? "image" : "images"}
                      {s.loading && <span className="text-amber-200">· loading…</span>}
                      {!!s.missing && <span className="text-red-300">· {s.missing} missing</span>}
                      {s.part && <span className="truncate">· {s.part}</span>}
                      {inView && <span className="ml-auto rounded bg-white/10 px-1 text-[10px] text-zinc-300">in view</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
