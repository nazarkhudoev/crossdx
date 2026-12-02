"use client";

import { useEffect, useRef, useState } from "react";
import { Enums, eventTarget } from "@cornerstonejs/core";
import { ToolGroupManager, store } from "@cornerstonejs/tools";
import { Maximize2, Minimize2 } from "lucide-react";
import { cineState, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { getEngine, ENGINE_ID } from "@/lib/dicom-viewer/viewer/rendering-engine";
import { STACK_GROUP } from "@/lib/dicom-viewer/viewer/tool-manager";
import { getViewport, growStack, isStack, refreshInfo, watchViewport } from "@/lib/dicom-viewer/viewer/viewport-manager";
import { assignSeries, setActiveViewport, stopCine, syncAfterLayout, toggleMaximize } from "@/lib/dicom-viewer/viewer/actions";
import { ViewportOverlay } from "./ViewportOverlay";
import { CineControls } from "./CineControls";
import { cx } from "./ui";

export const SERIES_DRAG_TYPE = "application/x-crossdx-series";

/**
 * One 2D viewport (a Cornerstone StackViewport). The viewport is enabled when
 * the cell mounts and disabled when it unmounts, which releases its rendering
 * resources; image data stays in Cornerstone's cache.
 */
export function DicomViewport({ viewportId, seriesKey }: { viewportId: string; seriesKey: string | null }) {
  const element = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [nearBottom, setNearBottom] = useState(false);
  // The series the viewport shows, and its stack changes, made one after another.
  const shownKey = useRef<string | null>(null);
  const changes = useRef<Promise<void>>(Promise.resolve());
  const series = viewer.use((s) => (seriesKey ? (s.series[seriesKey] ?? null) : null));
  const active = viewer.use((s) => s.activeViewportId === viewportId);
  const maximized = viewer.use((s) => s.maximized === viewportId);

  // Enable / disable the Cornerstone viewport with the cell.
  useEffect(() => {
    const el = element.current;
    if (!el) return;
    const engine = getEngine();
    engine.enableElement({ viewportId, element: el, type: Enums.ViewportType.STACK, defaultOptions: { background: [0, 0, 0] } });
    ToolGroupManager.getToolGroup(STACK_GROUP)?.addViewport(viewportId, ENGINE_ID);
    const unwatch = watchViewport(el, viewportId);
    // Keep the camera on resize (maximise / restore, panels, window size), so the
    // image, zoom and pan stay as the user left them.
    const resize = new ResizeObserver(() => {
      if (!engine.hasBeenDestroyed) engine.resize(true, true);
    });
    resize.observe(el);
    setReady(true);
    syncAfterLayout();
    return () => {
      resize.disconnect();
      unwatch();
      stopCine(viewportId);
      ToolGroupManager.getToolGroup(STACK_GROUP)?.removeViewports(ENGINE_ID, viewportId);
      if (!engine.hasBeenDestroyed) engine.disableElement(viewportId);
      shownKey.current = null;
      setReady(false);
    };
  }, [viewportId]);

  // Show the series.
  useEffect(() => {
    if (!ready) return;
    const v = getViewport(viewportId);
    if (!v || !isStack(v)) return;
    if (!series) {
      shownKey.current = null;
      setLoadError(null);
      return;
    }
    let cancelled = false;
    // More images of the series already shown have arrived: keep the reader's
    // place and settings, and wait while they are drawing or playing a clip.
    const busy = () => store.state.isInteractingWithTool || store.state.isMultiPartToolActive || !!cineState.get(viewportId)?.playing;
    const show = async () => {
      if (shownKey.current === series.key) {
        while (!cancelled && busy()) await new Promise((resolve) => setTimeout(resolve, 300));
        if (!cancelled) await growStack(viewportId, series.imageIds);
        return;
      }
      if (cancelled) return;
      setLoadError(null);
      shownKey.current = series.key;
      await v.setStack(series.imageIds, 0);
      if (shownKey.current !== series.key) return;
      v.resetCamera();
      v.render();
      refreshInfo(viewportId);
    };
    changes.current = changes.current.then(show).catch((e: unknown) => {
      if (!cancelled) setLoadError(series.unsupported ?? describe(e));
    });
    return () => {
      cancelled = true;
    };
    // Re-run only when a different set of images is shown.
  }, [ready, viewportId, series?.key, series?.imageIds.length]);

  // Image load failures for this stack.
  useEffect(() => {
    if (!series) return;
    const ids = new Set(series.imageIds);
    const onFail = (e: Event) => {
      const d = (e as CustomEvent<{ imageId?: string; error?: unknown }>).detail;
      if (d?.imageId && ids.has(d.imageId)) setLoadError(series.unsupported ?? describe(d.error));
    };
    eventTarget.addEventListener(Enums.Events.IMAGE_LOAD_FAILED, onFail);
    eventTarget.addEventListener(Enums.Events.IMAGE_LOAD_ERROR, onFail);
    return () => {
      eventTarget.removeEventListener(Enums.Events.IMAGE_LOAD_FAILED, onFail);
      eventTarget.removeEventListener(Enums.Events.IMAGE_LOAD_ERROR, onFail);
    };
  }, [series]);

  return (
    <div
      className={cx("group relative h-full w-full overflow-hidden bg-black", active ? "ring-2 ring-teal-400 ring-inset" : "ring-1 ring-white/10 ring-inset")}
      data-viewport-id={viewportId}
      data-active={active || undefined}
      onPointerDownCapture={() => setActiveViewport(viewportId)}
      onPointerMove={(e) => {
        // Cine controls appear when the pointer is near the bottom edge, so they don't cover the image while drawing.
        const r = e.currentTarget.getBoundingClientRect();
        const near = e.clientY > r.bottom - 90 && e.buttons === 0;
        if (near !== nearBottom) setNearBottom(near);
      }}
      onPointerLeave={() => setNearBottom(false)}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(SERIES_DRAG_TYPE)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        const key = e.dataTransfer.getData(SERIES_DRAG_TYPE);
        setDragOver(false);
        if (key) {
          e.preventDefault();
          e.stopPropagation();
          assignSeries(viewportId, key);
        }
      }}
      onDoubleClick={(e) => {
        // Double-click on empty space maximises; double-clicks on annotations edit their text.
        if ((e.target as Element).closest("svg [data-annotation-uid], svg g[data-id]")) return;
        toggleMaximize(viewportId);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={element} className="absolute inset-0" />
      <ViewportOverlay viewportId={viewportId} series={series} />
      {!series && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-xs text-zinc-500">
          Drag a series here
          <br />
          or select one in the list
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black px-6">
          <div className="rounded-md border border-red-500/40 bg-red-950/85 px-3 py-2 text-center text-xs text-red-100" role="alert">
            This image couldn&apos;t be displayed: {loadError}
          </div>
        </div>
      )}
      {series && series.imageIds.length > 1 && <CineControls viewportId={viewportId} series={series} reveal={nearBottom} />}
      <button
        type="button"
        onClick={() => toggleMaximize(viewportId)}
        className="absolute top-1 left-1/2 z-10 ml-5 hidden rounded bg-black/60 p-1 text-zinc-300 group-hover:block hover:text-white"
        title={maximized ? "Restore layout" : "Maximise viewport"}
        aria-label={maximized ? "Restore layout" : "Maximise viewport"}
      >
        {maximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      </button>
      {dragOver && <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-teal-300 bg-teal-400/10" />}
    </div>
  );
}

function describe(error: unknown): string {
  const e = (error as { error?: unknown })?.error ?? error;
  const text = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  if (/transfer syntax|not supported|unsupported/i.test(text)) return "its compression format isn't supported.";
  if (/truncat|out of range|beyond|offset/i.test(text)) return "the file appears to be incomplete or damaged.";
  return text ? text.slice(0, 160) : "the image data couldn't be decoded.";
}
