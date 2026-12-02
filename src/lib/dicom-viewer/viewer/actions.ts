import { utilities as toolUtilities } from "@cornerstonejs/tools";
import { cache } from "@cornerstonejs/core";
import { wadouri } from "@cornerstonejs/dicom-image-loader";
import type { ImportFailure, ParsedDicomFile } from "../types/dicom";
import type { LayoutId, ToolName, ViewerMode } from "../types/viewport";
import { LAYOUTS } from "../types/viewport";
import { cineState, MPR_VIEWPORT_IDS, viewer, type BlendMode } from "../state/viewer-state";
import { organiseStudies } from "../dicom/study-organizer";
import { forgetHeaders } from "../dicom/metadata-provider";
import { importFiles } from "../dicom/dicom-import";
import { createRemoteQueue } from "../dicom/remote-queue";
import { verifyDownload } from "../dicom/verify-download";
import type { SourceFile } from "../dicom/file-sources";
import { isCandidate } from "../dicom/file-sources";
import type { RemoteFile } from "../types/source";
import { GROUP_TOOLS, MPR_GROUP, STACK_GROUP, VOLUME3D_GROUP, setPrimaryTool } from "./tool-manager";
import { getViewport } from "./viewport-manager";
import { indexSeriesImages, removeAllMeasurements } from "./measurements";
import { setSliceSync } from "./synchronization";
import { releaseVolume, setProjection, set3dPreset } from "./volume-manager";

/*
 * The viewer's commands, used by the toolbar, panels and keyboard shortcuts.
 */

const parsedFiles = new Map<number, ParsedDicomFile>();
export const getParsedFile = (fileIndex: number) => parsedFiles.get(fileIndex);

let importAbort: AbortController | null = null;

export async function importSources(sources: SourceFile[]) {
  const candidates = sources.filter(isCandidate);
  const skipped = sources.length - candidates.length;
  importAbort?.abort();
  const abort = (importAbort = new AbortController());
  viewer.set({ error: null, importing: { total: candidates.length, processed: 0, imported: 0, failed: 0, bytes: 0, done: false, startedAt: Date.now() } });
  let regroupTimer: ReturnType<typeof setTimeout> | null = null;
  const regroup = () => {
    const studies = organiseStudies(parsedFiles.values());
    const series = Object.fromEntries(studies.flatMap((st) => st.series.map((s) => [s.key, s])));
    viewer.set({ studies, series });
    indexSeriesImages();
    // The first series goes into the first empty viewport automatically.
    const state = viewer.get();
    if (!state.cells.some((c) => c.seriesKey) && studies[0]?.series[0]) assignSeries(state.cells[0]!.viewportId, studies[0].series[0].key);
  };
  const progress = await importFiles(candidates, {
    signal: abort.signal,
    onBatch(files, failures, p) {
      for (const f of files) parsedFiles.set(f.fileIndex, f);
      viewer.set((s) => ({ importing: p, failures: failures.length ? [...s.failures, ...failures] : s.failures }));
      // Regroup at most twice a second while importing.
      if (!regroupTimer)
        regroupTimer = setTimeout(() => {
          regroupTimer = null;
          regroup();
        }, 500);
    },
  });
  if (regroupTimer) clearTimeout(regroupTimer);
  regroup();
  viewer.set({ importing: { ...progress, done: true } });
  if (!progress.imported && sources.length) viewer.set({ error: "None of the files could be opened as DICOM images." });
  if (skipped) viewer.set((s) => ({ failures: [...s.failures, { fileName: `${skipped} file${skipped === 1 ? "" : "s"}`, path: "", reason: "not-dicom", message: "Skipped: not DICOM by name (text, PDF, images, archives)" }] }));
}

const DOWNLOADS = 6;
const RETRY_DELAYS_MS = [1000, 3000];
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

class DownloadRefused extends Error {}

async function downloadRemote(f: RemoteFile, signal: AbortSignal): Promise<File> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(f.url, { credentials: "same-origin", signal, cache: "no-store" });
      if (response.ok) {
        const bytes = await response.arrayBuffer();
        await verifyDownload(bytes, { size: f.size, sha256: response.headers.get("X-Content-SHA256") });
        return new File([bytes], f.name, { type: "application/dicom" });
      }
      const message = response.status === 404 ? "not found or no longer available to you" : `server answered ${response.status}`;
      throw response.status < 500 ? new DownloadRefused(message) : new Error(message);
    } catch (e) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (signal.aborted || e instanceof DownloadRefused || delay === undefined) throw e;
      await sleep(delay);
    }
  }
}

/** The series on screen, the active viewport's first. */
function seriesOnScreen(): string[] {
  const s = viewer.get();
  const cells = [...visibleCells()].sort((a, b) => Number(b.viewportId === s.activeViewportId) - Number(a.viewportId === s.activeViewportId));
  return cells.map((c) => (c.seriesKey ? s.series[c.seriesKey]?.seriesInstanceUid : undefined)).filter((uid): uid is string => !!uid);
}

/**
 * Opens files handed over by the embedding page while they download: images
 * appear as they arrive, the series asked for first. Until all of a series has
 * arrived it is marked as loading and can't be reconstructed, because a volume
 * built from part of a scan would look complete without being so.
 */
export async function importRemote(files: RemoteFile[], initialSeriesUid?: string | null) {
  const abort = new AbortController();
  importAbort?.abort();
  importAbort = abort;
  const aborted = () => abort.signal.aborted;
  const queue = createRemoteQueue(files, initialSeriesUid);
  const ready: Array<{ index: number; source: SourceFile }> = [];
  let downloaded = false;
  let done = 0;
  let bytes = 0;
  const failed = (failure: ImportFailure) => viewer.set((s) => ({ failures: [...s.failures, failure] }));
  viewer.set({ error: null, downloading: { done, total: files.length, bytes } });

  const regroup = (complete = false) => {
    const studies = organiseStudies(parsedFiles.values());
    const all = studies.flatMap((st) => st.series);
    for (const x of all) {
      x.missing = queue.missing(x.seriesInstanceUid);
      x.loading = queue.isLoading(x.seriesInstanceUid);
      if (x.loading) {
        x.reconstructable = false;
        x.reconstructableReason = "It is still loading";
      }
    }
    viewer.set({ studies, series: Object.fromEntries(all.map((x) => [x.key, x])) });
    indexSeriesImages();
    const state = viewer.get();
    if (state.cells.some((c) => c.seriesKey)) return;
    const wanted = all.find((x) => x.seriesInstanceUid === initialSeriesUid) ?? (complete || !initialSeriesUid ? all[0] : undefined);
    if (wanted) assignSeries(state.cells[0]!.viewportId, wanted.key);
  };
  // Straight away until there is something to see, then every second and a half.
  let timer: ReturnType<typeof setTimeout> | null = null;
  const scheduleRegroup = () => {
    if (!viewer.get().cells.some((c) => c.seriesKey)) return regroup();
    timer ??= setTimeout(() => {
      timer = null;
      if (!aborted()) regroup();
    }, 1500);
  };

  const download = async () => {
    while (!aborted()) {
      const i = queue.next(seriesOnScreen());
      if (i === null) return;
      const f = files[i]!;
      try {
        const file = await downloadRemote(f, abort.signal);
        if (aborted()) return;
        bytes += file.size;
        ready.push({ index: i, source: { file, path: f.name } });
      } catch (e) {
        if (aborted()) return;
        queue.settle(i, { failed: true });
        failed({ fileName: f.name, path: f.name, reason: "download", message: `Couldn't be downloaded: ${e instanceof Error ? e.message : String(e)}` });
      }
      done++;
      viewer.set({ downloading: { done, total: files.length, bytes } });
    }
  };
  const read = async () => {
    while (!aborted()) {
      const batch = ready.splice(0);
      if (!batch.length) {
        if (downloaded) return;
        await sleep(100);
        continue;
      }
      const seriesByPath = new Map<string, string>();
      await importFiles(
        batch.map((b) => b.source),
        {
          signal: abort.signal,
          onBatch(parsed, failures) {
            if (aborted()) return;
            for (const f of parsed) {
              parsedFiles.set(f.fileIndex, f);
              seriesByPath.set(f.path, f.summary.seriesInstanceUid);
            }
            failures.forEach(failed);
          },
        },
      );
      if (aborted()) return;
      for (const b of batch) {
        const seriesUid = seriesByPath.get(b.source.path);
        queue.settle(b.index, seriesUid === undefined ? { failed: true } : { seriesUid });
      }
      scheduleRegroup();
    }
  };
  await Promise.all([
    Promise.all(Array.from({ length: Math.min(DOWNLOADS, files.length) }, download)).then(() => {
      downloaded = true;
    }),
    read(),
  ]);
  if (timer) clearTimeout(timer);
  if (aborted()) return;
  regroup(true);
  viewer.set({ downloading: null });
  if (files.length && !parsedFiles.size) viewer.set({ error: "None of the images could be opened." });
}

/** Closes everything and frees the files and caches. */
export function closeAll() {
  importAbort?.abort();
  for (const c of viewer.get().cells) stopCine(c.viewportId);
  releaseVolume(viewer.get().volumeSeriesKey ? (viewer.get().series[viewer.get().volumeSeriesKey!] ?? null) : null);
  removeAllMeasurements();
  viewer.set((s) => ({
    studies: [],
    series: {},
    importing: null,
    downloading: null,
    failures: [],
    cells: s.cells.map((c) => ({ ...c, seriesKey: null })),
    mode: "standard",
    volumeSeriesKey: null,
    maximized: null,
    measurements: [],
    error: null,
  }));
  setTimeout(() => {
    cache.purgeCache();
    wadouri.dataSetCacheManager.purge();
    wadouri.fileManager.purge();
    forgetHeaders();
    parsedFiles.clear();
  }, 0);
}

export function assignSeries(viewportId: string, seriesKey: string) {
  stopCine(viewportId);
  viewer.set((s) => ({ cells: s.cells.map((c) => (c.viewportId === viewportId ? { ...c, seriesKey } : c)), activeViewportId: viewportId }));
}

/** Puts a series into the active viewport (or the next empty one in the layout). */
export function openSeries(seriesKey: string) {
  const s = viewer.get();
  if (s.mode !== "standard") setMode("standard");
  assignSeries(s.activeViewportId, seriesKey);
}

export function visibleCells() {
  const s = viewer.get();
  const { rows, columns } = LAYOUTS[s.layout];
  return s.cells.slice(0, rows * columns);
}

export function setLayout(layout: LayoutId) {
  viewer.set((s) => {
    const n = LAYOUTS[layout].rows * LAYOUTS[layout].columns;
    const visible = s.cells.slice(0, n);
    const active = visible.some((c) => c.viewportId === s.activeViewportId) ? s.activeViewportId : visible[0]!.viewportId;
    // Fill new cells with the next series, so a bigger layout shows something to compare.
    const used = new Set(visible.map((c) => c.seriesKey).filter(Boolean));
    const pool = Object.values(s.series)
      .map((x) => x.key)
      .filter((k) => !used.has(k));
    const cells = s.cells.map((c, i) => (i < n && !c.seriesKey && pool.length ? { ...c, seriesKey: pool.shift()! } : c));
    return { layout, maximized: null, mode: "standard", activeViewportId: active, cells };
  });
  syncAfterLayout();
}

export function toggleMaximize(viewportId?: string) {
  const s = viewer.get();
  const id = viewportId ?? s.activeViewportId;
  viewer.set({ maximized: s.maximized ? null : id, activeViewportId: id });
}

export function setActiveViewport(viewportId: string) {
  if (viewer.get().activeViewportId !== viewportId) viewer.set({ activeViewportId: viewportId });
}

export function groupForViewport(viewportId: string) {
  if (viewportId === MPR_VIEWPORT_IDS.volume3d) return VOLUME3D_GROUP;
  if (viewportId.startsWith("dv-mpr")) return MPR_GROUP;
  return STACK_GROUP;
}

/** Selects the left-button tool in every group that offers it. */
export function setActiveTool(tool: ToolName) {
  let applied = false;
  for (const g of [STACK_GROUP, MPR_GROUP, VOLUME3D_GROUP]) if (GROUP_TOOLS[g]!.includes(tool)) applied = setPrimaryTool(g, tool) || applied;
  if (applied) viewer.set({ activeTool: tool });
}

export function setMode(mode: ViewerMode, seriesKey?: string) {
  const s = viewer.get();
  if (mode === "standard") {
    viewer.set({ mode, maximized: null, activeViewportId: s.cells[0]!.viewportId });
    if (s.activeTool === "Crosshairs" || s.activeTool === "TrackballRotate") setActiveTool("WindowLevel");
    syncAfterLayout();
    return;
  }
  const key = seriesKey ?? s.cells.find((c) => c.viewportId === s.activeViewportId)?.seriesKey ?? s.volumeSeriesKey;
  const series = key ? s.series[key] : undefined;
  if (!series) {
    viewer.set({ error: "Choose a series first." });
    return;
  }
  if (!series.reconstructable) {
    viewer.set({ error: `${series.seriesDescription || "This series"} can't be reconstructed: ${series.reconstructableReason ?? "unsupported"}.` });
    return;
  }
  for (const c of s.cells) stopCine(c.viewportId);
  if (s.volumeSeriesKey && s.volumeSeriesKey !== series.key) releaseVolume(s.series[s.volumeSeriesKey] ?? null);
  viewer.set({ mode, volumeSeriesKey: series.key, maximized: null, activeViewportId: MPR_VIEWPORT_IDS.axial, error: null, blendMode: "composite", slabThickness: 0 });
  setSliceSync([], false);
  setActiveTool(mode === "3d" && s.activeTool === "WindowLevel" ? "Crosshairs" : s.activeTool === "WindowLevel" ? "Crosshairs" : s.activeTool);
}

export function setBlend(blendMode: BlendMode, slabThickness?: number) {
  const slab = slabThickness ?? (blendMode === "composite" ? 0 : Math.max(viewer.get().slabThickness, 10));
  viewer.set({ blendMode, slabThickness: slab });
  setProjection(blendMode, slab);
}

export function setPreset3d(preset: string) {
  viewer.set({ preset3d: preset });
  set3dPreset(MPR_VIEWPORT_IDS.volume3d, preset);
}

export function setSyncScroll(enabled: boolean) {
  viewer.set({ syncScroll: enabled });
  syncAfterLayout();
}

export function syncAfterLayout() {
  // Runs after React has mounted the viewports of the new layout.
  setTimeout(() => {
    const s = viewer.get();
    const ids = s.mode === "standard" ? visibleCells().filter((c) => c.seriesKey && getViewport(c.viewportId)).map((c) => c.viewportId) : [];
    setSliceSync(ids, s.syncScroll && ids.length > 1);
  }, 50);
}

// Cine

export function playCine(viewportId: string, fps?: number, loop?: boolean) {
  const v = getViewport(viewportId);
  if (!v) return;
  const current = cineState.get(viewportId) ?? { playing: false, fps: 15, loop: true };
  const next = { playing: true, fps: fps ?? current.fps, loop: loop ?? current.loop };
  toolUtilities.cine.stopClip(v.element);
  toolUtilities.cine.playClip(v.element, { framesPerSecond: next.fps, loop: next.loop });
  cineState.set(viewportId, next);
}

export function stopCine(viewportId: string) {
  const v = getViewport(viewportId);
  const current = cineState.get(viewportId);
  if (v) toolUtilities.cine.stopClip(v.element);
  if (current?.playing) cineState.set(viewportId, { ...current, playing: false });
}

export function toggleCine(viewportId: string) {
  if (cineState.get(viewportId)?.playing) stopCine(viewportId);
  else playCine(viewportId);
}

export function setCineOptions(viewportId: string, options: { fps?: number; loop?: boolean }) {
  const current = cineState.get(viewportId) ?? { playing: false, fps: 15, loop: true };
  const next = { ...current, ...options };
  cineState.set(viewportId, next);
  if (next.playing) playCine(viewportId, next.fps, next.loop);
}
