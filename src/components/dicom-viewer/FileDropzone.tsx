"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FolderOpen, FilePlus2, Upload } from "lucide-react";
import { fromDataTransfer } from "@/lib/dicom-viewer/dicom/file-sources";
import { importSources } from "@/lib/dicom-viewer/viewer/actions";
import { SERIES_DRAG_TYPE } from "./DicomViewport";

/**
 * Accepts files and folders dropped anywhere on the viewer. When nothing is
 * open it also shows the start screen.
 */
export function FileDropzone({ empty, onOpenFiles, onOpenFolder, disabled, children }: { empty: boolean; onOpenFiles: () => void; onOpenFolder: () => void; disabled?: boolean; children: ReactNode }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    // Files dropped outside the drop area must not make the browser open them.
    const stop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);
  return (
    <div
      className="relative h-full w-full"
      onDragOver={(e) => {
        if (disabled || !e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes(SERIES_DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={async (e) => {
        if (disabled || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(false);
        const sources = await fromDataTransfer(e.dataTransfer);
        void importSources(sources);
      }}
    >
      {children}
      {empty && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-950 p-6">
          <div className="max-w-md rounded-xl border border-dashed border-white/15 px-8 py-10 text-center">
            <Upload className="mx-auto size-8 text-teal-300" />
            <h1 className="mt-3 text-base font-semibold text-zinc-100">Open DICOM images</h1>
            <p className="mt-1 text-[13px] text-zinc-400">Drag files or a whole folder here (a CT or MR study, an ultrasound clip, an X-ray), or choose them.</p>
            <div className="mt-5 flex justify-center gap-2">
              <button type="button" onClick={onOpenFolder} className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-2 text-[13px] font-medium text-white hover:bg-teal-500">
                <FolderOpen className="size-4" /> Open folder
              </button>
              <button type="button" onClick={onOpenFiles} className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-2 text-[13px] text-zinc-100 hover:bg-white/15">
                <FilePlus2 className="size-4" /> Open files
              </button>
            </div>
            <p className="mt-5 text-[11px] text-zinc-500">The images are read in this browser and are not uploaded anywhere.</p>
          </div>
        </div>
      )}
      {over && (
        <div className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-xl border-2 border-dashed border-teal-300 bg-teal-500/10 text-sm font-medium text-teal-100">
          Drop files or folders to open them
        </div>
      )}
    </div>
  );
}
