"use client";

import { seriesForViewport, viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";

const TOOL_NAMES: Record<string, string> = {
  WindowLevel: "Window / level",
  StackScroll: "Scroll",
  PlanarRotate: "Free rotate",
  PlanarFreehandROI: "Freehand ROI",
  RectangleROI: "Rectangle ROI",
  EllipticalROI: "Ellipse ROI",
  CircleROI: "Circle ROI",
  ArrowAnnotate: "Arrow",
  Label: "Text",
  CobbAngle: "Cobb angle",
  TrackballRotate: "3D rotate",
};

export function StatusBar() {
  const s = viewer.use((x) => x);
  const info = viewportInfo.use(s.activeViewportId);
  const series = seriesForViewport(s.activeViewportId);
  const images = s.studies.reduce((n, st) => n + st.imageCount, 0);
  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-white/10 bg-zinc-950 px-3 text-[11px] text-zinc-400" role="status">
      <span>
        Tool: <span className="text-zinc-200">{TOOL_NAMES[s.activeTool] ?? s.activeTool}</span>
      </span>
      <span>
        Mode: <span className="text-zinc-200">{s.mode === "standard" ? "2D" : s.mode === "mpr" ? "MPR" : "3D"}</span>
      </span>
      {series && (
        <span className="truncate">
          {series.modality} · {series.seriesDescription || "No description"} {info ? `· ${info.imageIndex + 1}/${info.imageCount}` : ""}
        </span>
      )}
      {s.syncScroll && s.mode === "standard" && <span className="text-teal-300">Scrolling synchronised</span>}
      {s.notice && <span className="text-amber-200">{s.notice}</span>}
      {s.error && (
        <span className="truncate text-red-300" role="alert">
          {s.error}{" "}
          <button type="button" className="underline" onClick={() => viewer.set({ error: null })}>
            Dismiss
          </button>
        </span>
      )}
      <span className="ml-auto">
        {s.studies.length} {s.studies.length === 1 ? "study" : "studies"} · {images} images
      </span>
    </footer>
  );
}
