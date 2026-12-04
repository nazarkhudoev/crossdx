import { wadouri } from "@cornerstonejs/dicom-image-loader";
import { zip } from "fflate";
import type { Split } from "../state/panes";
import type { Series } from "../types/series";
import type { Study } from "../types/study";
import { getViewport } from "./viewport-manager";

/*
 * Exports. Screenshots composite the rendered image, the annotation layer and
 * an information band. Original DICOM files are handed back byte for byte
 * from the files that were opened; nothing is ever written into them.
 */

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const safe = (s: string) => s.replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(0, 80) || "image";

async function svgToImage(svg: SVGSVGElement, width: number, height: number): Promise<HTMLImageElement | null> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const text = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** A viewport as shown: the rendered image with, optionally, the measurement layer on top. */
async function viewportCanvas(viewportId: string, withAnnotations: boolean): Promise<HTMLCanvasElement | null> {
  const v = getViewport(viewportId);
  if (!v) return null;
  v.render();
  const source = v.canvas;
  if (!source.width || !source.height) return null;
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  if (withAnnotations) {
    const svg = v.element.querySelector("svg.svg-layer") as SVGSVGElement | null;
    if (svg) {
      const img = await svgToImage(svg, source.clientWidth, source.clientHeight);
      if (img) ctx.drawImage(img, 0, 0, source.width, source.height);
    }
  }
  return out;
}

/** PNG of a viewport as shown (with measurements), plus a band of image information. */
export async function viewportPng(viewportId: string, info: string[], withAnnotations = true): Promise<Blob | null> {
  const v = getViewport(viewportId);
  const source = await viewportCanvas(viewportId, withAnnotations);
  if (!v || !source) return null;
  const scale = source.width / Math.max(1, v.canvas.clientWidth);
  const band = info.length ? Math.round((info.length * 18 + 12) * scale) : 0;
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height + band;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(source, 0, 0);
  if (band) {
    ctx.fillStyle = "#0b0f14";
    ctx.fillRect(0, source.height, out.width, band);
    ctx.fillStyle = "#e5e7eb";
    ctx.font = `${Math.round(13 * scale)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = "top";
    info.forEach((line, i) => ctx.fillText(line, Math.round(10 * scale), source.height + Math.round((8 + i * 18) * scale)));
  }
  return await new Promise((resolve) => out.toBlob(resolve, "image/png"));
}

/** One cell of a layout export: the viewport to draw and the caption above it, or an empty cell. */
export type LayoutTile = { viewportId: string; caption: string } | null;

/**
 * PNG of a whole layout: each viewport as shown (with measurements), fitted
 * into its cell of the grid with a caption. `split` gives the columns and rows
 * as fractions of `grid`, the grid's size on screen in CSS pixels, so the image
 * is arranged as on screen. Cells are on average at least `minCellWidth` pixels
 * wide, so a small window still gives a readable image, and the whole image at
 * most `maxWidth`, so it stays a sensible size.
 */
export async function layoutPng(tiles: LayoutTile[], split: Split, grid: { width: number; height: number }, maxWidth = 2400, minCellWidth = 640): Promise<Blob | null> {
  const gap = 2;
  const columns = split.columns.length;
  const rows = split.rows.length;
  const width = Math.max(1, grid.width);
  const scale = Math.min(Math.max(window.devicePixelRatio || 1, (minCellWidth * columns) / width), maxWidth / width);
  const widths = split.columns.map((f) => Math.max(64, Math.round(f * grid.width * scale)));
  const heights = split.rows.map((f) => Math.max(64, Math.round(f * grid.height * scale)));
  const before = (sizes: number[], i: number) => sizes.slice(0, i).reduce((a, b) => a + b + gap, 0);
  const out = document.createElement("canvas");
  out.width = before(widths, columns) - gap;
  out.height = before(heights, rows) - gap;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#27272a";
  ctx.fillRect(0, 0, out.width, out.height);
  let drawn = 0;
  for (let i = 0; i < columns * rows; i++) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const cw = widths[column]!;
    const ch = heights[row]!;
    const x = before(widths, column);
    const y = before(heights, row);
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y, cw, ch);
    const tile = tiles[i];
    const image = tile ? await viewportCanvas(tile.viewportId, true) : null;
    if (!tile || !image) continue;
    const fit = Math.min(cw / image.width, ch / image.height);
    const w = image.width * fit;
    const h = image.height * fit;
    ctx.drawImage(image, x + (cw - w) / 2, y + (ch - h) / 2, w, h);
    if (tile.caption) {
      const size = Math.max(11, Math.round(12 * scale));
      ctx.font = `600 ${size}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(x, y, Math.min(cw, ctx.measureText(tile.caption).width + size), size + Math.round(size * 0.8));
      ctx.fillStyle = "#e5e7eb";
      ctx.fillText(tile.caption, x + size / 2, y + size * 0.4, cw - size);
    }
    drawn++;
  }
  if (!drawn) return null;
  return await new Promise((resolve) => out.toBlob(resolve, "image/png"));
}

export function originalFile(fileIndex: number): File | null {
  return (wadouri.fileManager.get(fileIndex) as File | undefined) ?? null;
}

/** The original file, byte for byte. Named with a .dcm extension so it opens in DICOM software. */
export function downloadOriginal(fileIndex: number, fallbackName: string) {
  const file = originalFile(fileIndex);
  if (!file) return;
  const name = file.name || fallbackName;
  download(new Blob([file], { type: "application/dicom" }), /\.dcm$/i.test(name) ? name : `${name}.dcm`);
}

/** The series' original files in a zip (stored, not recompressed), named in display order. */
export async function downloadSeriesZip(series: Series, study: Study | undefined, onProgress?: (done: number, total: number) => void) {
  const indexes = [...new Set(series.images.map((i) => i.fileIndex))];
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  const used = new Set<string>();
  let done = 0;
  for (const [n, idx] of indexes.entries()) {
    const file = originalFile(idx);
    if (!file) continue;
    let name = `${String(n + 1).padStart(4, "0")}_${safe(file.name)}`;
    if (!/\.dcm$/i.test(name)) name += ".dcm";
    while (used.has(name)) name = `x${name}`;
    used.add(name);
    entries[name] = [new Uint8Array(await file.arrayBuffer()), { level: 0 }];
    onProgress?.(++done, indexes.length);
  }
  const data = await new Promise<Uint8Array>((resolve, reject) => zip(entries, (err, out) => (err ? reject(err) : resolve(out))));
  const title = [study?.patientId, series.seriesNumber ? `S${series.seriesNumber}` : null, series.seriesDescription].filter(Boolean).join("_");
  download(new Blob([data as BlobPart], { type: "application/zip" }), `${safe(title || "series")}.zip`);
}

export { safe };
