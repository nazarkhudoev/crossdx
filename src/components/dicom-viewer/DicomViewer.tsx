"use client";

import { useEffect, useRef, useState } from "react";
import { initCornerstone } from "@/lib/dicom-viewer/dicom/cornerstone-init";
import { fromFileList } from "@/lib/dicom-viewer/dicom/file-sources";
import { loadPanes, savePanes } from "@/lib/dicom-viewer/state/panes";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { closeAll, importRemote, importSources } from "@/lib/dicom-viewer/viewer/actions";
import type { ViewerSource } from "@/lib/dicom-viewer/types/source";
import { installShortcuts } from "@/lib/dicom-viewer/viewer/keyboard-shortcuts";
import { setRerender, watchMeasurements } from "@/lib/dicom-viewer/viewer/measurements";
import { ensureToolGroups } from "@/lib/dicom-viewer/viewer/tool-manager";
import { destroyEngine, getEngine } from "@/lib/dicom-viewer/viewer/rendering-engine";
import { FileDropzone } from "./FileDropzone";
import { MeasurementPanel } from "./MeasurementPanel";
import { MetadataPanel } from "./MetadataPanel";
import { SeriesBrowser } from "./SeriesBrowser";
import { SidePanel } from "./SidePanel";
import { ShortcutHelp } from "./ShortcutHelp";
import { StatusBar } from "./StatusBar";
import { TextPrompt } from "./TextPrompt";
import { ViewerToolbar } from "./ViewerToolbar";
import { ViewportGrid } from "./ViewportGrid";
import { cx, formatBytes } from "./ui";

/**
 * The standalone DICOM viewer: toolbar, series browser, viewports, details
 * panel and status bar. Images are opened from the user's computer and stay in
 * the browser.
 */
export function DicomViewer({ source }: { source?: ViewerSource } = {}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [failure, setFailure] = useState<string | null>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const empty = viewer.use((s) => s.studies.length === 0 && !s.importing && !s.downloading) && !source;
  // Covers the viewports only until the first images are there.
  const downloading = viewer.use((s) => (s.studies.length ? null : s.downloading));
  const rightTab = viewer.use((s) => s.rightTab);
  const measurementCount = viewer.use((s) => s.measurements.length);

  useEffect(() => {
    let cancelled = false;
    let cleanup: Array<() => void> = [];
    initCornerstone()
      .then(() => {
        if (cancelled) return;
        ensureToolGroups();
        getEngine();
        setRerender(() => getEngine().render());
        cleanup = [installShortcuts(), watchMeasurements()];
        // A handle for automated browser tests during development.
        if (process.env.NODE_ENV !== "production") Object.assign(window, { __dicomViewer: { engine: getEngine(), viewer } });
        setState("ready");
        if (source) {
          viewer.set({ source });
          void importRemote(source.files, source.initialSeriesUid);
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setFailure(e instanceof Error ? e.message : String(e));
        setState("failed");
      });
    return () => {
      cancelled = true;
      cleanup.forEach((f) => f());
    };
  }, []);

  // The viewer fills the window exactly. Cornerstone briefly adds helper
  // elements to the page (when drawing thumbnails, for one); if the page could
  // scroll they would flash a scrollbar and shift the whole layout.
  useEffect(() => {
    const roots = [document.documentElement, document.body];
    const before = roots.map((el) => el.style.overflow);
    roots.forEach((el) => (el.style.overflow = "hidden"));
    return () => roots.forEach((el, i) => (el.style.overflow = before[i]!));
  }, []);

  // Panel and viewport sizes are remembered in this browser.
  useEffect(() => {
    viewer.set(loadPanes());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = viewer.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => savePanes(viewer.get()), 400);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
      savePanes(viewer.get());
    };
  }, []);

  // Free everything when leaving the page.
  useEffect(
    () => () => {
      closeAll();
      viewer.set({ source: null });
      destroyEngine();
    },
    [],
  );

  // Folder chooser attributes aren't in React's types.
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
    folderInput.current?.setAttribute("directory", "");
  }, [state]);

  if (state === "failed")
    return (
      <div className="flex h-dvh items-center justify-center bg-zinc-950 p-6 text-center text-sm text-zinc-300">
        <div>
          <p className="font-semibold text-zinc-100">The viewer couldn&apos;t start.</p>
          <p className="mt-1 text-zinc-400">{failure}</p>
          <p className="mt-3 text-xs text-zinc-500">It needs a browser with WebGL 2 (a current Chrome, Edge, Firefox or Safari) and hardware acceleration turned on.</p>
        </div>
      </div>
    );
  if (state === "loading") return <div className="flex h-dvh items-center justify-center bg-zinc-950 text-sm text-zinc-400">Starting the viewer…</div>;

  const openFiles = () => filesInput.current?.click();
  const openFolder = () => folderInput.current?.click();
  const onChosen = (list: FileList | null) => {
    if (list?.length) void importSources(fromFileList(list));
  };

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-zinc-950 text-zinc-200" data-dicom-viewer>
      <ViewerToolbar onOpenFiles={openFiles} onOpenFolder={openFolder} />
      <div className="flex min-h-0 flex-1">
        <SidePanel side="left" label="Series browser">
          <SeriesBrowser onOpenFolder={openFolder} />
        </SidePanel>
        <main className="relative min-w-0 flex-1 bg-black">
          <FileDropzone empty={empty} onOpenFiles={openFiles} onOpenFolder={openFolder} disabled={!!source}>
            <ViewportGrid />
          </FileDropzone>
          {downloading && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-zinc-950/90" role="status" aria-live="polite">
              <div className="w-72 text-center text-[13px] text-zinc-300">
                <p className="font-medium text-zinc-100">Loading the images…</p>
                <p className="mt-1 tabular-nums text-zinc-400">
                  {downloading.done} of {downloading.total} files · {formatBytes(downloading.bytes)}
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded bg-white/10">
                  <div className="h-full bg-teal-400 transition-[width]" style={{ width: `${(downloading.done / Math.max(1, downloading.total)) * 100}%` }} />
                </div>
              </div>
            </div>
          )}
        </main>
        <SidePanel side="right" label="Details" className="flex flex-col">
          <div className="flex h-9 shrink-0 border-b border-white/10 text-[12px]" role="tablist">
            {(
              [
                ["metadata", "Image details"],
                ["measurements", `Measurements${measurementCount ? ` (${measurementCount})` : ""}`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={rightTab === id}
                onClick={() => viewer.set({ rightTab: id })}
                className={cx("flex-1 border-b-2 px-2", rightTab === id ? "border-teal-400 text-zinc-100" : "border-transparent text-zinc-400 hover:text-zinc-200")}
              >
                {label}
              </button>
            ))}
          </div>
          {rightTab === "metadata" ? <MetadataPanel /> : <MeasurementPanel />}
        </SidePanel>
      </div>
      <StatusBar />
      <ShortcutHelp />
      <TextPrompt />
      <input ref={filesInput} type="file" multiple hidden onChange={(e) => (onChosen(e.target.files), (e.target.value = ""))} aria-label="Choose DICOM files" />
      <input ref={folderInput} type="file" multiple hidden onChange={(e) => (onChosen(e.target.files), (e.target.value = ""))} aria-label="Choose a folder of DICOM files" />
      <noscript>The viewer needs JavaScript.</noscript>
    </div>
  );
}
