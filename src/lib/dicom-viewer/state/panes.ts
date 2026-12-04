import { LAYOUTS, type LayoutId, type ViewerMode } from "../types/viewport";

/*
 * The sizes of the viewer's areas: the side panels' widths in pixels, and each
 * layout's columns and rows as fractions that add up to 1. They are a
 * convenience of this browser, kept in localStorage; nothing about patients is.
 */

export interface Split {
  columns: number[];
  rows: number[];
}

export interface Panes {
  leftOpen: boolean;
  rightOpen: boolean;
  leftWidth: number;
  rightWidth: number;
  splits: Record<string, Split>;
}

export const DEFAULT_PANES: Panes = { leftOpen: true, rightOpen: true, leftWidth: 288, rightWidth: 320, splits: {} };
export const PANEL_MIN = 180;
const PANEL_MAX = 640;
const VIEWPORTS_MIN = 320;
/** Dragging a panel narrower than this closes it. */
export const PANEL_CLOSE = 100;
export const VIEWPORT_MIN_PX = 120;

export const equal = (n: number) => Array.from({ length: n }, () => 1 / n);

export const splitKey = (mode: ViewerMode, layout: LayoutId) => (mode === "standard" ? layout : mode);

function shape(key: string): { columns: number; rows: number } | null {
  if (key === "mpr") return { columns: 3, rows: 1 };
  if (key === "3d") return { columns: 2, rows: 2 };
  return LAYOUTS[key as LayoutId] ?? null;
}

export function splitFor(splits: Record<string, Split>, mode: ViewerMode, layout: LayoutId): Split {
  const key = splitKey(mode, layout);
  const { columns, rows } = shape(key)!;
  return splits[key] ?? { columns: equal(columns), rows: equal(rows) };
}

/** Moves the divider after `index` by `delta` (a fraction of the whole), keeping both neighbours at least `min`. */
export function moveDivider(fractions: number[], index: number, delta: number, min: number): number[] {
  const a = fractions[index];
  const b = fractions[index + 1];
  if (a === undefined || b === undefined || !Number.isFinite(delta)) return fractions;
  const least = Math.min(min, (a + b) / 2);
  const next = Math.max(least, Math.min(a + b - least, a + delta));
  return fractions.map((f, i) => (i === index ? next : i === index + 1 ? a + b - next : f));
}

/** A panel's width, leaving room for the viewports and the other panel. */
export function clampPanel(width: number, available: number, other: number) {
  return Math.round(Math.max(PANEL_MIN, Math.min(width, PANEL_MAX, Math.max(PANEL_MIN, available - other - VIEWPORTS_MIN))));
}

const validFractions = (value: unknown, n: number): value is number[] =>
  Array.isArray(value) && value.length === n && value.every((f) => typeof f === "number" && f > 0.01 && f <= 1) && Math.abs(value.reduce((a: number, b: number) => a + b, 0) - 1) < 0.01;

/** Reads saved sizes, ignoring anything that isn't usable. */
export function parsePanes(json: string | null): Panes {
  try {
    const saved = JSON.parse(json ?? "") as Partial<Panes> | null;
    if (!saved || typeof saved !== "object") return DEFAULT_PANES;
    const width = (w: unknown, fallback: number) => (typeof w === "number" && w >= PANEL_MIN && w <= PANEL_MAX ? w : fallback);
    const splits: Record<string, Split> = {};
    for (const [key, split] of Object.entries(saved.splits ?? {})) {
      const s = shape(key);
      if (s && validFractions(split?.columns, s.columns) && validFractions(split?.rows, s.rows)) splits[key] = { columns: split.columns, rows: split.rows };
    }
    return {
      leftOpen: saved.leftOpen !== false,
      rightOpen: saved.rightOpen !== false,
      leftWidth: width(saved.leftWidth, DEFAULT_PANES.leftWidth),
      rightWidth: width(saved.rightWidth, DEFAULT_PANES.rightWidth),
      splits,
    };
  } catch {
    return DEFAULT_PANES;
  }
}

const STORAGE_KEY = "crossdx-dicom-viewer-panes";

export function loadPanes(): Panes {
  try {
    return parsePanes(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PANES;
  }
}

export function savePanes({ leftOpen, rightOpen, leftWidth, rightWidth, splits }: Panes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ leftOpen, rightOpen, leftWidth, rightWidth, splits }));
  } catch {
    // Storage is off or full; the sizes last until the page is closed.
  }
}
