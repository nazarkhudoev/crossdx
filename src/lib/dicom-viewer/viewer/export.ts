import { wadouri } from "@cornerstonejs/dicom-image-loader";
import { zip } from "fflate";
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

/** PNG of a viewport as shown (with measurements), plus a band of image information. */
export async function viewportPng(viewportId: string, info: string[], withAnnotations = true): Promise<Blob | null> {
  const v = getViewport(viewportId);
  if (!v) return null;
  v.render();
  const source = v.canvas;
  const cssW = source.clientWidth;
  const cssH = source.clientHeight;
  const scale = source.width / Math.max(1, cssW);
  const band = info.length ? Math.round((info.length * 18 + 12) * scale) : 0;
  const out = document.createElement("canvas");
  out.width = source.width;
  out.height = source.height + band;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  if (withAnnotations) {
    const svg = v.element.querySelector("svg.svg-layer") as SVGSVGElement | null;
    if (svg) {
      const img = await svgToImage(svg, cssW, cssH);
      if (img) ctx.drawImage(img, 0, 0, source.width, source.height);
    }
  }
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
