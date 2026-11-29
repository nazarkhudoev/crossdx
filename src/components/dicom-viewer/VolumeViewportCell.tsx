"use client";

import { useEffect, useRef, useState } from "react";
import { Enums } from "@cornerstonejs/core";
import { ToolGroupManager } from "@cornerstonejs/tools";
import { Maximize2, Minimize2 } from "lucide-react";
import { MPR_VIEWPORT_IDS, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import type { VolumeViewKind } from "@/lib/dicom-viewer/types/viewport";
import { ENGINE_ID, getEngine } from "@/lib/dicom-viewer/viewer/rendering-engine";
import { MPR_GROUP, VOLUME3D_GROUP } from "@/lib/dicom-viewer/viewer/tool-manager";
import { refreshInfo, watchViewport } from "@/lib/dicom-viewer/viewer/viewport-manager";
import { setActiveViewport, toggleMaximize } from "@/lib/dicom-viewer/viewer/actions";
import { setProjection, show3d, showMpr } from "@/lib/dicom-viewer/viewer/volume-manager";
import { ViewportOverlay } from "./ViewportOverlay";
import { cx } from "./ui";

const ORIENTATION = {
  axial: Enums.OrientationAxis.AXIAL,
  coronal: Enums.OrientationAxis.CORONAL,
  sagittal: Enums.OrientationAxis.SAGITTAL,
} as const;

const TITLES: Record<VolumeViewKind, string> = { axial: "Axial", coronal: "Coronal", sagittal: "Sagittal", volume3d: "3D" };

/**
 * One reformatted plane (an orthographic Cornerstone VolumeViewport) or the 3D
 * rendering (VOLUME_3D) of the volume being reconstructed.
 */
export function VolumeViewportCell({ kind }: { kind: VolumeViewKind }) {
  const viewportId = MPR_VIEWPORT_IDS[kind];
  const element = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const seriesKey = viewer.use((s) => s.volumeSeriesKey);
  const series = viewer.use((s) => (s.volumeSeriesKey ? (s.series[s.volumeSeriesKey] ?? null) : null));
  const active = viewer.use((s) => s.activeViewportId === viewportId);
  const maximized = viewer.use((s) => s.maximized === viewportId);

  useEffect(() => {
    const el = element.current;
    if (!el || !series) return;
    const engine = getEngine();
    const is3d = kind === "volume3d";
    engine.enableElement({
      viewportId,
      element: el,
      type: is3d ? Enums.ViewportType.VOLUME_3D : Enums.ViewportType.ORTHOGRAPHIC,
      defaultOptions: is3d ? { background: [0, 0, 0] } : { orientation: ORIENTATION[kind], background: [0, 0, 0] },
    });
    const groupId = is3d ? VOLUME3D_GROUP : MPR_GROUP;
    ToolGroupManager.getToolGroup(groupId)?.addViewport(viewportId, ENGINE_ID);
    const unwatch = watchViewport(el, viewportId);
    // Keep the camera on resize, so maximise / restore doesn't jump back to the centre slice.
    const resize = new ResizeObserver(() => !engine.hasBeenDestroyed && engine.resize(true, true));
    resize.observe(el);
    let cancelled = false;
    setError(null);
    (is3d ? show3d(series, viewportId, viewer.get().preset3d) : showMpr(series, [viewportId]))
      .then(() => {
        if (cancelled) return;
        if (!is3d) {
          const { blendMode, slabThickness } = viewer.get();
          if (blendMode !== "composite") setProjection(blendMode, slabThickness);
        }
        refreshInfo(viewportId);
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "The volume couldn't be built."));
    return () => {
      cancelled = true;
      resize.disconnect();
      unwatch();
      ToolGroupManager.getToolGroup(groupId)?.removeViewports(ENGINE_ID, viewportId);
      if (!engine.hasBeenDestroyed) engine.disableElement(viewportId);
    };
    // Rebuild when a different series is reconstructed.
  }, [seriesKey, kind]);

  return (
    <div
      className={cx("group relative h-full w-full overflow-hidden bg-black", active ? "ring-2 ring-teal-400 ring-inset" : "ring-1 ring-white/10 ring-inset")}
      data-viewport-id={viewportId}
      data-active={active || undefined}
      onPointerDownCapture={() => setActiveViewport(viewportId)}
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={(e) => {
        if ((e.target as Element).closest("[data-cine]")) return;
        toggleMaximize(viewportId);
      }}
    >
      <div ref={element} className="absolute inset-0" />
      {kind === "volume3d" ? (
        <div className="pointer-events-none absolute top-1.5 left-2 text-[11px] font-semibold text-teal-200 [text-shadow:0_0_3px_#000]">3D volume rendering</div>
      ) : (
        <ViewportOverlay viewportId={viewportId} series={series} title={TITLES[kind]} />
      )}
      {error && (
        <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-md border border-red-500/40 bg-red-950/85 px-3 py-2 text-center text-xs text-red-100" role="alert">
          {error}
        </div>
      )}
      <button
        type="button"
        onClick={() => toggleMaximize(viewportId)}
        className="absolute top-1 left-1/2 z-10 ml-5 hidden rounded bg-black/60 p-1 text-zinc-300 group-hover:block hover:text-white"
        title={maximized ? "Restore layout" : "Maximise viewport"}
        aria-label={maximized ? "Restore layout" : "Maximise viewport"}
      >
        {maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      </button>
    </div>
  );
}
