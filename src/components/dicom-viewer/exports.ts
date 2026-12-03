"use client";

import { metaData } from "@cornerstonejs/core";
import { annotation } from "@cornerstonejs/tools";
import { headerBytes } from "@/lib/dicom-viewer/dicom/metadata-provider";
import { MPR_VIEWPORT_IDS, notify, seriesForViewport, viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { isStillLoading } from "@/lib/dicom-viewer/state/series-status";
import { LAYOUTS } from "@/lib/dicom-viewer/types/viewport";
import { visibleCells } from "@/lib/dicom-viewer/viewer/actions";
import { askText } from "@/lib/dicom-viewer/viewer/tool-manager";
import { download, downloadOriginal, downloadSeriesZip, layoutPng, safe, viewportPng, type LayoutTile } from "@/lib/dicom-viewer/viewer/export";
import { formatDate, formatName } from "./ui";

/** Viewer-level export commands (they read the active viewport from the store). */

function screenshotLines(withDetails: boolean) {
  const s = viewer.get();
  const id = s.activeViewportId;
  const series = seriesForViewport(id);
  const info = viewportInfo.get(id);
  const study = series ? s.studies.find((st) => st.key === series.studyKey) : undefined;
  const lines = withDetails
    ? [
        [formatName(study?.patientName ?? null), study?.patientId ? `ID ${study.patientId}` : null, formatDate(study?.studyDate ?? null), study?.studyDescription].filter(Boolean).join("  ·  "),
        [
          series?.modality,
          series?.seriesNumber !== null && series?.seriesNumber !== undefined ? `Series ${series.seriesNumber}` : null,
          series?.seriesDescription,
          series && isStillLoading(series, id, info) ? "Series still loading" : info ? `${series?.isMultiFrame ? "Frame" : "Image"} ${info.imageIndex + 1}/${info.imageCount}` : null,
          series?.missing ? `Incomplete: ${series.missing} missing` : null,
          info?.windowWidth !== null && info?.windowWidth !== undefined ? `W ${info.windowWidth} L ${info.windowCenter}` : null,
          info ? `Zoom ${(info.zoom * 100).toFixed(0)}%` : null,
        ]
          .filter(Boolean)
          .join("  ·  "),
        `Exported from CrossDx DICOM Viewer ${new Date().toLocaleString()} — not for diagnostic use without the original images`,
      ]
    : [];
  return { id, series, info, lines };
}

export async function exportScreenshot(withDetails: boolean) {
  const { id, series, info, lines } = screenshotLines(withDetails);
  const blob = await viewportPng(id, lines, withDetails);
  if (!blob) return notify("Nothing to export in this viewport.");
  const name = [series?.modality, series?.seriesDescription, info ? `img${info.imageIndex + 1}` : null].filter(Boolean).join("_");
  download(blob, `${safe(name || "viewport")}.png`);
}

export function exportOriginalImage() {
  const s = viewer.get();
  const series = seriesForViewport(s.activeViewportId);
  const info = viewportInfo.get(s.activeViewportId);
  const image = series?.images[info?.imageIndex ?? 0];
  if (image) downloadOriginal(image.fileIndex, `image-${(info?.imageIndex ?? 0) + 1}.dcm`);
}

export async function exportSeriesZip() {
  const s = viewer.get();
  const series = seriesForViewport(s.activeViewportId);
  if (!series) return;
  notify("Preparing the series zip…");
  await downloadSeriesZip(series, s.studies.find((st) => st.key === series.studyKey));
}

/**
 * Measurements as a DICOM Structured Report (TID 1500), written by the
 * Cornerstone adapters with dcmjs. It is a new object that references the
 * measured images; the images themselves are not changed.
 */
export async function exportDicomSr() {
  // Loaded on demand: the adapters and dcmjs are only needed for this export.
  const [{ adaptersSR }, { default: dcmjs }] = await Promise.all([import("@cornerstonejs/adapters"), import("dcmjs")]);
  const all = annotation.state.getAllAnnotations() as Array<{ metadata: { toolName: string; referencedImageId?: string } }>;
  const supported = new Set(adaptersSR.Cornerstone3D.MeasurementReport.measurementAdapterByToolType.keys());
  const usable = all.filter((a) => a.metadata.referencedImageId && supported.has(a.metadata.toolName));
  if (!usable.length) return notify("None of the measurements can be saved as DICOM SR (they need to be drawn on a 2D image).");
  const toolState: Record<string, Record<string, { data: unknown[] }>> = {};
  for (const a of usable) {
    const byTool = (toolState[a.metadata.referencedImageId!] ??= {});
    (byTool[a.metadata.toolName] ??= { data: [] }).data.push(a);
  }
  const naturalized = new Map<string, Record<string, unknown>>();
  const instance = (imageId: string) => {
    const base = imageId.replace(/[&?]frame=\d+.*/, "");
    let n = naturalized.get(base);
    if (!n) {
      const bytes = headerBytes(base);
      if (!bytes) return undefined;
      const dict = dcmjs.data.DicomMessage.readFile(bytes, { ignoreErrors: true, untilTag: "7FE00010" } as never);
      n = { ...dcmjs.data.DicomMetaDictionary.naturalizeDataset(dict.dict), _meta: dcmjs.data.DicomMetaDictionary.namifyDataset(dict.meta) } as Record<string, unknown>;
      naturalized.set(base, n);
    }
    return n;
  };
  const provider = {
    get(type: string, imageId: string) {
      if (type === "instance") return instance(imageId);
      if (type === "frameNumber") return Number(/[&?]frame=(\d+)/.exec(imageId)?.[1] ?? 1);
      return metaData.get(type, imageId);
    },
  };
  try {
    const report = adaptersSR.Cornerstone3D.MeasurementReport.generateReport(toolState, provider, {
      SeriesDescription: "CrossDx measurements",
      SeriesNumber: 9901,
      Manufacturer: "CrossDx",
    });
    const buffer = dcmjs.data.datasetToDict(report.dataset).write();
    const first = instance(usable[0]!.metadata.referencedImageId!) as { PatientID?: string } | undefined;
    download(new Blob([buffer], { type: "application/dicom" }), `${safe(`measurements_${first?.PatientID ?? "SR"}`)}.dcm`);
    if (usable.length < all.length) notify(`${all.length - usable.length} annotation(s) aren't supported in DICOM SR and were left out.`);
  } catch (e) {
    notify(`DICOM SR couldn't be created: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const PLANE_TITLES: Record<string, string> = {
  [MPR_VIEWPORT_IDS.axial]: "Axial",
  [MPR_VIEWPORT_IDS.coronal]: "Coronal",
  [MPR_VIEWPORT_IDS.sagittal]: "Sagittal",
  [MPR_VIEWPORT_IDS.volume3d]: "3D",
};

/** A short caption for a viewport: the plane or series, and the image shown. */
function viewportCaption(viewportId: string) {
  const s = viewer.get();
  const series = s.mode === "standard" ? seriesForViewport(viewportId) : s.volumeSeriesKey ? s.series[s.volumeSeriesKey] : undefined;
  const info = viewportInfo.get(viewportId);
  const plane = PLANE_TITLES[viewportId];
  // While a series is arriving its image numbers aren't final, so a report mustn't quote them.
  const loading = !!series && isStillLoading(series, viewportId, info);
  const incomplete = loading ? "series still loading" : series?.missing ? `incomplete series, ${series.missing} missing` : null;
  const image = !loading && info && info.imageCount > 0 && viewportId !== MPR_VIEWPORT_IDS.volume3d ? `image ${info.imageIndex + 1}/${info.imageCount}` : null;
  return [plane, series?.modality, series?.seriesDescription, image, incomplete].filter(Boolean).join(" · ");
}

/** The viewports of the current layout in screen order, with the grid's size; empty cells are null. */
export function currentLayout(): { tiles: LayoutTile[]; columns: number; rows: number } {
  const s = viewer.get();
  if (s.mode === "mpr") return { columns: 3, rows: 1, tiles: [MPR_VIEWPORT_IDS.axial, MPR_VIEWPORT_IDS.coronal, MPR_VIEWPORT_IDS.sagittal].map((id) => ({ viewportId: id, caption: viewportCaption(id) })) };
  if (s.mode === "3d")
    return {
      columns: 2,
      rows: 2,
      tiles: [MPR_VIEWPORT_IDS.axial, MPR_VIEWPORT_IDS.volume3d, MPR_VIEWPORT_IDS.coronal, MPR_VIEWPORT_IDS.sagittal].map((id) => ({ viewportId: id, caption: viewportCaption(id) })),
    };
  const { rows, columns } = LAYOUTS[s.layout];
  return { columns, rows, tiles: visibleCells().map((c) => (c.seriesKey ? { viewportId: c.viewportId, caption: viewportCaption(c.viewportId) } : null)) };
}

/**
 * Exports the selected viewport, or the whole layout, through the embedding
 * page's capture action — in a case, into the specialist's report.
 */
export async function exportToCaseReport(scope: "viewport" | "layout") {
  const capture = viewer.get().source?.capture;
  if (!capture) return;
  let suggested: string;
  let render: () => Promise<Blob | null>;
  if (scope === "viewport") {
    const id = viewer.get().activeViewportId;
    suggested = viewportCaption(id);
    render = () => viewportPng(id, [], true);
  } else {
    const { tiles, columns, rows } = currentLayout();
    const shown = tiles.filter((t): t is NonNullable<LayoutTile> => !!t);
    const names = [...new Set(shown.map((t) => PLANE_TITLES[t.viewportId] ?? seriesForViewport(t.viewportId)?.seriesDescription).filter(Boolean))];
    const s = viewer.get();
    const layoutName = s.mode === "mpr" ? "MPR" : s.mode === "3d" ? "3D" : `${LAYOUTS[s.layout].label} layout`;
    suggested = [layoutName, names.join(", ")].filter(Boolean).join(" · ");
    const grid = document.querySelector("[data-viewport-grid]")?.getBoundingClientRect();
    const cell = grid ? { width: grid.width / columns, height: grid.height / rows } : { width: 512, height: 512 };
    render = () => layoutPng(tiles, columns, rows, cell);
  }
  const title = await askText(suggested, { label: "Title for this image", action: capture.label });
  if (title === null) return;
  const blob = await render();
  if (!blob) return notify(scope === "viewport" ? "Nothing to export in this viewport." : "Nothing to export in this layout.");
  try {
    await capture.save(blob, title || suggested || "Viewer capture");
    notify(scope === "viewport" ? "The viewport was added to your report." : "The layout was added to your report.");
  } catch (e) {
    notify(e instanceof Error ? e.message : "The image couldn't be saved.");
  }
}
