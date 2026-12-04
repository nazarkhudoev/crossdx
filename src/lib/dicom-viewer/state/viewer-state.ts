import type { ImportFailure, ImportProgress } from "../types/dicom";
import type { Series } from "../types/series";
import type { Study } from "../types/study";
import type { CellState, LayoutId, ToolName, ViewerMode, ViewportInfo } from "../types/viewport";
import type { MeasurementRow } from "../types/annotation";
import type { ViewerSource } from "../types/source";
import { DEFAULT_PANES, type Panes } from "./panes";
import { createKeyedStore, createStore } from "./store";

export const MAX_CELLS = 9;
export const cellId = (i: number) => `dv-cell-${i}`;
export const MPR_VIEWPORT_IDS = { axial: "dv-mpr-axial", coronal: "dv-mpr-coronal", sagittal: "dv-mpr-sagittal", volume3d: "dv-3d" } as const;

export type BlendMode = "composite" | "mip" | "minip" | "average";

export interface ViewerState extends Panes {
  studies: Study[];
  series: Record<string, Series>;
  importing: ImportProgress | null;
  /** Downloading the files of a remote source. */
  downloading: { done: number; total: number; bytes: number } | null;
  source: ViewerSource | null;
  failures: ImportFailure[];
  layout: LayoutId;
  /** Viewport shown alone; the layout itself is kept, so restoring brings it back. */
  maximized: string | null;
  cells: CellState[];
  activeViewportId: string;
  activeTool: ToolName;
  mode: ViewerMode;
  volumeSeriesKey: string | null;
  volumeLoading: { loaded: number; total: number } | null;
  blendMode: BlendMode;
  slabThickness: number;
  preset3d: string;
  syncScroll: boolean;
  rightTab: "metadata" | "measurements";
  measurements: MeasurementRow[];
  showHelp: boolean;
  error: string | null;
  notice: string | null;
}

export const viewer = createStore<ViewerState>({
  studies: [],
  series: {},
  importing: null,
  downloading: null,
  source: null,
  failures: [],
  layout: "1x1",
  maximized: null,
  cells: Array.from({ length: MAX_CELLS }, (_, i) => ({ viewportId: cellId(i), seriesKey: null })),
  activeViewportId: cellId(0),
  activeTool: "WindowLevel",
  mode: "standard",
  volumeSeriesKey: null,
  volumeLoading: null,
  blendMode: "composite",
  slabThickness: 0,
  preset3d: "CT-Bone",
  syncScroll: false,
  ...DEFAULT_PANES,
  rightTab: "metadata",
  measurements: [],
  showHelp: false,
  error: null,
  notice: null,
});

/** Live per-viewport details (slice, window, zoom), updated from Cornerstone events. */
export const viewportInfo = createKeyedStore<ViewportInfo>();

/** Cine state per viewport. */
export const cineState = createKeyedStore<{ playing: boolean; fps: number; loop: boolean }>();

export function seriesForViewport(viewportId: string): Series | null {
  const s = viewer.get();
  if (viewportId.startsWith("dv-mpr") || viewportId === MPR_VIEWPORT_IDS.volume3d) return s.volumeSeriesKey ? (s.series[s.volumeSeriesKey] ?? null) : null;
  const cell = s.cells.find((c) => c.viewportId === viewportId);
  return cell?.seriesKey ? (s.series[cell.seriesKey] ?? null) : null;
}

export function notify(notice: string) {
  viewer.set({ notice });
  setTimeout(() => {
    if (viewer.get().notice === notice) viewer.set({ notice: null });
  }, 4000);
}
