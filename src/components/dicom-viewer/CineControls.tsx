"use client";

import { useEffect } from "react";
import { utilities as toolUtilities } from "@cornerstonejs/tools";
import { ChevronLeft, ChevronRight, Pause, Play, Repeat } from "lucide-react";
import { cineState, viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import type { Series } from "@/lib/dicom-viewer/types/series";
import { playCine, setCineOptions, stopCine, toggleCine } from "@/lib/dicom-viewer/viewer/actions";
import { getViewport, jumpToIndex, scrollBy } from "@/lib/dicom-viewer/viewer/viewport-manager";
import { cx } from "./ui";

/**
 * Cine playback and frame navigation, using Cornerstone's cine tool. Shown on
 * the active viewport for multi-frame objects, and near the bottom edge of any stack.
 */
export function CineControls({ viewportId, series, reveal }: { viewportId: string; series: Series; reveal: boolean }) {
  const info = viewportInfo.use(viewportId);
  const cine = cineState.use(viewportId);
  const active = viewer.use((s) => s.activeViewportId === viewportId);
  const fps = cine?.fps ?? series.frameRate ?? 15;
  const loop = cine?.loop ?? true;
  const playing = !!cine?.playing;

  // A clip that doesn't loop stops at its last frame.
  useEffect(() => {
    if (!playing || loop) return;
    const t = setInterval(() => {
      const v = getViewport(viewportId);
      if (v && !toolUtilities.cine.getToolState(v.element)?.intervalId) stopCine(viewportId);
    }, 300);
    return () => clearInterval(t);
  }, [playing, loop, viewportId]);

  const total = info?.imageCount ?? series.imageIds.length;
  const index = info?.imageIndex ?? 0;
  return (
    <div
      className={cx(
        "absolute bottom-9 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-md border border-white/10 bg-zinc-900/90 px-1.5 py-1 text-[11px] text-zinc-200 shadow-lg",
        playing || reveal || (active && series.isMultiFrame) ? "flex" : "hidden",
      )}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      data-cine
    >
      <button type="button" className="rounded p-1 hover:bg-white/10" onClick={() => scrollBy(viewportId, -1)} title="Previous frame" aria-label="Previous frame">
        <ChevronLeft className="size-3.5" />
      </button>
      <button
        type="button"
        className="rounded bg-teal-500/20 p-1 text-teal-100 hover:bg-teal-500/30"
        onClick={() => (cine ? toggleCine(viewportId) : playCine(viewportId, fps, loop))}
        title={playing ? "Pause" : "Play"}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </button>
      <button type="button" className="rounded p-1 hover:bg-white/10" onClick={() => scrollBy(viewportId, 1)} title="Next frame" aria-label="Next frame">
        <ChevronRight className="size-3.5" />
      </button>
      <input
        type="range"
        min={1}
        max={total}
        value={index + 1}
        onChange={(e) => jumpToIndex(viewportId, Number(e.target.value) - 1)}
        className="mx-1 w-28 accent-teal-400"
        aria-label="Frame"
      />
      <span className="w-14 text-center tabular-nums">
        {index + 1}/{total}
      </span>
      <label className="flex items-center gap-1" title="Frames per second">
        <input
          type="number"
          min={1}
          max={120}
          value={fps}
          onChange={(e) => setCineOptions(viewportId, { fps: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })}
          className="w-11 rounded border border-white/10 bg-black/40 px-1 py-0.5 text-right tabular-nums"
          aria-label="Frames per second"
        />
        fps
      </label>
      <button
        type="button"
        className={cx("rounded p-1", loop ? "text-teal-200" : "text-zinc-500 hover:text-zinc-300")}
        onClick={() => setCineOptions(viewportId, { loop: !loop })}
        title={loop ? "Looping" : "Play once"}
        aria-label="Loop"
        aria-pressed={loop}
      >
        <Repeat className="size-3.5" />
      </button>
    </div>
  );
}
