export type LayoutId = "1x1" | "1x2" | "2x1" | "2x2" | "3x3" | "1x3";

export const LAYOUTS: Record<LayoutId, { rows: number; columns: number; label: string }> = {
  "1x1": { rows: 1, columns: 1, label: "1 × 1" },
  "1x2": { rows: 1, columns: 2, label: "1 × 2" },
  "2x1": { rows: 2, columns: 1, label: "2 × 1" },
  "2x2": { rows: 2, columns: 2, label: "2 × 2" },
  "3x3": { rows: 3, columns: 3, label: "3 × 3" },
  "1x3": { rows: 1, columns: 3, label: "1 × 3" },
};

/** Standard: stacks in a grid. MPR: axial, coronal and sagittal of one volume. 3D: MPR plus a volume rendering. */
export type ViewerMode = "standard" | "mpr" | "3d";

export type VolumeViewKind = "axial" | "coronal" | "sagittal" | "volume3d";

export interface CellState {
  /** Stable id used as the Cornerstone viewport id. */
  viewportId: string;
  seriesKey: string | null;
}

export type ToolName =
  | "WindowLevel"
  | "Zoom"
  | "Pan"
  | "StackScroll"
  | "PlanarRotate"
  | "Length"
  | "Bidirectional"
  | "Angle"
  | "CobbAngle"
  | "RectangleROI"
  | "EllipticalROI"
  | "CircleROI"
  | "PlanarFreehandROI"
  | "ArrowAnnotate"
  | "Label"
  | "Probe"
  | "Crosshairs"
  | "TrackballRotate";

export interface ViewportInfo {
  viewportId: string;
  imageIndex: number;
  imageCount: number;
  windowWidth: number | null;
  windowCenter: number | null;
  zoom: number;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  invert: boolean;
  imageId: string | null;
  /** Orientation letters at the top, right, bottom and left edges, e.g. A / L / P / R. */
  orientation: { top: string; right: string; bottom: string; left: string } | null;
  sliceLocation: number | null;
}
