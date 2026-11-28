import { eventTarget } from "@cornerstonejs/core";
import { annotation, Enums as ToolEnums } from "@cornerstonejs/tools";
import type { MeasurementRow } from "../types/annotation";
import { viewer } from "../state/viewer-state";

/*
 * Measurements and annotations live in Cornerstone's annotation state (tied to
 * the image they were drawn on, so they persist when scrolling away and back).
 * This module keeps a flat list for the side panel and for export, refreshed
 * on Cornerstone's annotation events.
 */

type Stats = Record<string, number | string | undefined>;

const TOOL_LABELS: Record<string, string> = {
  Length: "Length",
  Bidirectional: "Bidirectional",
  Angle: "Angle",
  CobbAngle: "Cobb angle",
  RectangleROI: "Rectangle ROI",
  EllipticalROI: "Ellipse ROI",
  CircleROI: "Circle ROI",
  PlanarFreehandROI: "Freehand ROI",
  ArrowAnnotate: "Arrow",
  Label: "Text",
  Probe: "Probe",
};

const num = (v: unknown, digits = 1) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : null);

function summarise(toolName: string, stats: Stats, text: string | undefined): { summary: string; values: Record<string, number | string> } {
  const values: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(stats)) if (typeof v === "number" || typeof v === "string") values[k] = v;
  const unit = (stats.unit as string) ?? "mm";
  const areaUnit = (stats.areaUnit as string) ?? "mm²";
  const mUnit = (stats.modalityUnit as string) ?? "";
  const parts: string[] = [];
  switch (toolName) {
    case "Length":
      if (num(stats.length)) parts.push(`${num(stats.length)} ${unit}`);
      break;
    case "Bidirectional":
      if (num(stats.length)) parts.push(`L ${num(stats.length)} ${unit}`);
      if (num(stats.width)) parts.push(`W ${num(stats.width)} ${unit}`);
      break;
    case "Angle":
      if (num(stats.angle)) parts.push(`${num(stats.angle)}°`);
      break;
    case "CobbAngle":
      if (num(stats.angle)) parts.push(`${num(stats.angle)}°`);
      break;
    case "Probe":
      if (stats.value !== undefined) parts.push(`${Array.isArray(stats.value) ? (stats.value as number[]).join(", ") : num(stats.value) ?? stats.value} ${mUnit}`.trim());
      break;
    case "ArrowAnnotate":
    case "Label":
      parts.push(text ? `“${text}”` : "No text");
      break;
    default:
      if (num(stats.area)) parts.push(`Area ${num(stats.area)} ${areaUnit}`);
      if (num(stats.mean)) parts.push(`Mean ${num(stats.mean)}`);
      if (num(stats.stdDev)) parts.push(`SD ${num(stats.stdDev)}`);
      if (num(stats.min) && num(stats.max)) parts.push(`Min ${num(stats.min)} / Max ${num(stats.max)} ${mUnit}`.trim());
      if (num(stats.perimeter)) parts.push(`Perimeter ${num(stats.perimeter)} ${unit}`);
  }
  if (text) values.text = text;
  return { summary: parts.join(" · ") || "Calculating…", values };
}

let imageToSeries = new Map<string, { seriesKey: string; index: number }>();
export function indexSeriesImages() {
  imageToSeries = new Map();
  for (const s of Object.values(viewer.get().series)) s.imageIds.forEach((id, index) => imageToSeries.set(id, { seriesKey: s.key, index }));
}

export function locate(imageId: string | null) {
  return imageId ? (imageToSeries.get(imageId) ?? null) : null;
}

export function readMeasurements(): MeasurementRow[] {
  const all = annotation.state.getAllAnnotations() as Array<{
    annotationUID?: string;
    metadata: { toolName: string; referencedImageId?: string };
    data: { cachedStats?: Record<string, Stats>; text?: string; label?: string };
    isVisible?: boolean;
    isLocked?: boolean;
  }>;
  const rows: MeasurementRow[] = [];
  let counter = 0;
  for (const a of all) {
    const toolName = a.metadata.toolName;
    if (!TOOL_LABELS[toolName] || !a.annotationUID) continue;
    counter++;
    const stats = Object.values(a.data.cachedStats ?? {})[0] ?? {};
    const text = a.data.text ?? a.data.label;
    const { summary, values } = summarise(toolName, stats, text);
    const imageId = a.metadata.referencedImageId ?? null;
    const where = locate(imageId);
    rows.push({
      annotationUID: a.annotationUID,
      toolName,
      label: `${TOOL_LABELS[toolName]} ${counter}`,
      summary,
      values,
      imageId,
      seriesKey: where?.seriesKey ?? null,
      sliceIndex: where?.index ?? null,
      visible: annotation.visibility.isAnnotationVisible(a.annotationUID) !== false,
      locked: annotation.locking.isAnnotationLocked(a.annotationUID),
    });
  }
  return rows;
}

let raf: number | null = null;
function refresh() {
  if (raf !== null) return;
  raf = requestAnimationFrame(() => {
    raf = null;
    viewer.set({ measurements: readMeasurements() });
  });
}

const EVENTS = [
  ToolEnums.Events.ANNOTATION_ADDED,
  ToolEnums.Events.ANNOTATION_COMPLETED,
  ToolEnums.Events.ANNOTATION_MODIFIED,
  ToolEnums.Events.ANNOTATION_REMOVED,
  ToolEnums.Events.ANNOTATION_VISIBILITY_CHANGE,
  ToolEnums.Events.ANNOTATION_LOCK_CHANGE,
];

export function watchMeasurements() {
  for (const e of EVENTS) eventTarget.addEventListener(e, refresh);
  return () => {
    for (const e of EVENTS) eventTarget.removeEventListener(e, refresh);
  };
}

export function removeMeasurement(uid: string) {
  annotation.state.removeAnnotation(uid);
  refresh();
  rerender();
}

export function removeAllMeasurements() {
  annotation.state.removeAllAnnotations();
  refresh();
  rerender();
}

export function setMeasurementVisible(uid: string, visible: boolean) {
  annotation.visibility.setAnnotationVisibility(uid, visible);
  refresh();
  rerender();
}

export function setAllVisible(visible: boolean) {
  for (const row of viewer.get().measurements) annotation.visibility.setAnnotationVisibility(row.annotationUID, visible);
  refresh();
  rerender();
}

export function selectMeasurement(uid: string) {
  annotation.selection.setAnnotationSelected(uid, true, false);
  rerender();
}

let rerenderFn: () => void = () => {};
export function setRerender(fn: () => void) {
  rerenderFn = fn;
}
function rerender() {
  rerenderFn();
}

export function measurementsCsv(rows: MeasurementRow[], seriesName: (key: string | null) => string) {
  const keys = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r.values)) keys.add(k);
  const columns = ["label", "tool", "series", "image", "summary", ...keys];
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.join(",")];
  for (const r of rows)
    lines.push(
      [r.label, r.toolName, seriesName(r.seriesKey), r.sliceIndex === null ? "" : r.sliceIndex + 1, r.summary, ...[...keys].map((k) => r.values[k])].map(esc).join(","),
    );
  return lines.join("\n");
}
