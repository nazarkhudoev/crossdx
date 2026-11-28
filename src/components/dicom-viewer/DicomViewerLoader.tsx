"use client";

import dynamic from "next/dynamic";
import type { ViewerSource } from "@/lib/dicom-viewer/types/source";

/** Cornerstone needs the browser (WebGL, workers), so the viewer is never rendered on the server. */
export const DicomViewerLoader = dynamic<{ source?: ViewerSource }>(() => import("./DicomViewer").then((m) => m.DicomViewer), {
  ssr: false,
  loading: () => <div className="flex h-dvh items-center justify-center bg-zinc-950 text-sm text-zinc-400">Loading the viewer…</div>,
});
