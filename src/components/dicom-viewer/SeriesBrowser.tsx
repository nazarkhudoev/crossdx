"use client";

import { AlertTriangle, FolderOpen } from "lucide-react";
import { useState } from "react";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { StudyTree } from "./StudyTree";
import { ImportProgress } from "./ImportProgress";
import { PanelHeading } from "./ui";

/** The left panel: studies and their series, with import progress and problems. */
export function SeriesBrowser({ onOpenFolder }: { onOpenFolder: () => void }) {
  const studies = viewer.use((s) => s.studies);
  const failures = viewer.use((s) => s.failures);
  const fromSource = viewer.use((s) => !!s.source);
  const [showFailures, setShowFailures] = useState(false);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelHeading>Studies</PanelHeading>
      <div className="min-h-0 flex-1 overflow-y-auto" role="tree" aria-label="Studies and series">
        {studies.map((st) => (
          <StudyTree key={st.key} study={st} />
        ))}
        {!studies.length && !fromSource && (
          <div className="p-4 text-center text-xs text-zinc-500">
            <p>No images open.</p>
            <button type="button" onClick={onOpenFolder} className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-zinc-200 hover:bg-white/15">
              <FolderOpen className="size-3.5" /> Open folder
            </button>
          </div>
        )}
      </div>
      {/* Below the list, so the list doesn't jump when it goes away. */}
      <ImportProgress />
      {failures.length > 0 && (
        <div className="shrink-0 border-t border-white/10">
          <button type="button" onClick={() => setShowFailures(!showFailures)} className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-[11px] text-amber-200 hover:bg-white/5" aria-expanded={showFailures}>
            <AlertTriangle className="size-3.5" />
            {failures.length} file{failures.length === 1 ? "" : "s"} couldn&apos;t be opened
          </button>
          {showFailures && (
            <ul className="max-h-48 overflow-y-auto px-3 pb-2 text-[11px]">
              {failures.map((f, i) => (
                <li key={i} className="border-t border-white/5 py-1">
                  <div className="truncate text-zinc-300" title={f.path || f.fileName}>
                    {f.path || f.fileName}
                  </div>
                  <div className="text-zinc-500">{f.message}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
