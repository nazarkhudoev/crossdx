"use client";

import { useRef, type ReactNode } from "react";
import { LAYOUTS } from "@/lib/dicom-viewer/types/viewport";
import { equal, moveDivider, splitFor, splitKey, VIEWPORT_MIN_PX } from "@/lib/dicom-viewer/state/panes";
import { MPR_VIEWPORT_IDS, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { DicomViewport } from "./DicomViewport";
import { ResizeHandle } from "./ResizeHandle";
import { VolumeViewportCell } from "./VolumeViewportCell";

/**
 * The viewports, with a divider between every two columns and rows. A maximised
 * viewport is laid over the grid rather than the others being removed, so each
 * keeps its state and the layout comes back as it was.
 */
export function ViewportGrid() {
  const mode = viewer.use((s) => s.mode);
  const layout = viewer.use((s) => s.layout);
  const cells = viewer.use((s) => s.cells);
  const maximized = viewer.use((s) => s.maximized);
  const splits = viewer.use((s) => s.splits);
  const volumeLoading = viewer.use((s) => s.volumeLoading);
  const { columns, rows } = splitFor(splits, mode, layout);

  let content: Array<{ id: string; view: ReactNode }>;
  if (mode === "standard") {
    const { rows: r, columns: c } = LAYOUTS[layout];
    content = cells.slice(0, r * c).map((cell) => ({ id: cell.viewportId, view: <DicomViewport viewportId={cell.viewportId} seriesKey={cell.seriesKey} /> }));
  } else {
    const kinds = mode === "3d" ? (["axial", "volume3d", "coronal", "sagittal"] as const) : (["axial", "coronal", "sagittal"] as const);
    content = kinds.map((kind) => ({ id: MPR_VIEWPORT_IDS[kind], view: <VolumeViewportCell kind={kind} /> }));
  }
  const track = (fractions: number[]) => fractions.map((f) => `minmax(0, ${f}fr)`).join(" ");
  return (
    <div data-viewport-grid className="relative grid h-full w-full gap-px bg-zinc-800" style={{ gridTemplateColumns: track(columns), gridTemplateRows: track(rows) }}>
      {content.map(({ id, view }, i) => (
        <div
          key={id}
          className={maximized === id ? "absolute inset-0 z-20" : "relative min-h-0 min-w-0"}
          // Placed explicitly, so the others stay where they are while one is maximised.
          style={maximized === id ? undefined : { gridColumn: (i % columns.length) + 1, gridRow: Math.floor(i / columns.length) + 1 }}
        >
          {view}
        </div>
      ))}
      {!maximized && (
        <>
          <Dividers axis="columns" fractions={columns} />
          <Dividers axis="rows" fractions={rows} />
        </>
      )}
      {volumeLoading && mode !== "standard" && (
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

function Dividers({ axis, fractions }: { axis: "columns" | "rows"; fractions: number[] }) {
  const start = useRef(fractions);
  const box = useRef<HTMLDivElement>(null);
  const vertical = axis === "columns";
  const apply = (next: number[]) =>
    viewer.set((s) => ({ splits: { ...s.splits, [splitKey(s.mode, s.layout)]: { ...splitFor(s.splits, s.mode, s.layout), [axis]: next } } }));
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-[15]">
      {fractions.slice(0, -1).map((_, i) => {
        const position = `${fractions.slice(0, i + 1).reduce((a, b) => a + b, 0) * 100}%`;
        return (
          <ResizeHandle
            key={i}
            orientation={vertical ? "vertical" : "horizontal"}
            label={`Resize ${vertical ? "columns" : "rows"} ${i + 1} and ${i + 2}`}
            className={vertical ? "pointer-events-auto absolute inset-y-0 w-2 -translate-x-1/2" : "pointer-events-auto absolute inset-x-0 h-2 -translate-y-1/2"}
            style={vertical ? { left: position } : { top: position }}
            onStart={() => {
              start.current = fractions;
            }}
            onMove={(pixels) => {
              const size = (vertical ? box.current?.clientWidth : box.current?.clientHeight) || 1;
              apply(moveDivider(start.current, i, pixels / size, VIEWPORT_MIN_PX / size));
            }}
            onReset={() => apply(equal(fractions.length))}
          />
        );
      })}
    </div>
  );
}
