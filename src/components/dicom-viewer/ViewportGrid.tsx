"use client";

import { LAYOUTS } from "@/lib/dicom-viewer/types/viewport";
import { MPR_VIEWPORT_IDS, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { DicomViewport } from "./DicomViewport";
import { VolumeViewportCell } from "./VolumeViewportCell";
import { cx } from "./ui";

/**
 * The viewports. A maximised viewport is laid over the grid rather than the
 * others being removed, so each keeps its state and the layout comes back as
 * it was.
 */
export function ViewportGrid() {
  const mode = viewer.use((s) => s.mode);
  const layout = viewer.use((s) => s.layout);
  const cells = viewer.use((s) => s.cells);
  const maximized = viewer.use((s) => s.maximized);
  const volumeLoading = viewer.use((s) => s.volumeLoading);

  if (mode !== "standard") {
    const kinds = mode === "3d" ? (["axial", "volume3d", "coronal", "sagittal"] as const) : (["axial", "coronal", "sagittal"] as const);
    return (
      <div data-viewport-grid className={cx("relative grid h-full w-full gap-px bg-zinc-800", mode === "3d" ? "grid-cols-2 grid-rows-2" : "grid-cols-3 grid-rows-1")}>
        {kinds.map((k) => (
          <div key={k} className={maximized === MPR_VIEWPORT_IDS[k] ? "absolute inset-0 z-20" : "relative min-h-0 min-w-0"}>
            <VolumeViewportCell kind={k} />
          </div>
        ))}
        {volumeLoading && (
          <div className="pointer-events-none absolute top-2 left-1/2 z-30 -translate-x-1/2 rounded-md bg-zinc-900/90 px-3 py-1.5 text-xs text-zinc-200 shadow" role="status">
            Building volume… {volumeLoading.loaded} / {volumeLoading.total} slices
            <div className="mt-1 h-1 w-48 overflow-hidden rounded bg-white/10">
              <div className="h-full bg-teal-400 transition-[width]" style={{ width: `${(volumeLoading.loaded / Math.max(1, volumeLoading.total)) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
    );
  }

  const { rows, columns } = LAYOUTS[layout];
  const visible = cells.slice(0, rows * columns);
  return (
    <div
      data-viewport-grid
      className="relative grid h-full w-full gap-px bg-zinc-800"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {visible.map((c) => (
        <div key={c.viewportId} className={maximized === c.viewportId ? "absolute inset-0 z-20" : "relative min-h-0 min-w-0"}>
          <DicomViewport viewportId={c.viewportId} seriesKey={c.seriesKey} />
        </div>
      ))}
    </div>
  );
}
