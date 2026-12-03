"use client";

import { isStillLoading } from "@/lib/dicom-viewer/state/series-status";
import { viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import type { Series } from "@/lib/dicom-viewer/types/series";
import { formatDate, formatName } from "./ui";

/** Corner and edge information drawn over a viewport, as on a PACS workstation. */
export function ViewportOverlay({ viewportId, series, title }: { viewportId: string; series: Series | null; title?: string }) {
  const info = viewportInfo.use(viewportId);
  const study = viewer.use((s) => (series ? s.studies.find((st) => st.key === series.studyKey) : undefined));
  if (!series) return null;
  const o = info?.orientation;
  return (
    <div className="pointer-events-none absolute inset-0 text-[11px] leading-[1.35] text-zinc-100 [text-shadow:0_0_3px_#000,0_0_2px_#000] select-none">
      <div className="absolute top-1.5 left-2 max-w-[45%] truncate">
        {title && <div className="font-semibold text-teal-200">{title}</div>}
        <div className="truncate font-medium">{formatName(study?.patientName ?? null) ?? "Unnamed patient"}</div>
        {study?.patientId && <div className="truncate">ID {study.patientId}</div>}
        {study?.studyDate && <div>{formatDate(study.studyDate)}</div>}
        {study?.studyDescription && <div className="truncate">{study.studyDescription}</div>}
      </div>
      <div className="absolute top-1.5 right-2 max-w-[45%] truncate text-right">
        <div className="truncate">
          {series.modality ?? "—"}
          {series.seriesNumber !== null && ` · Se ${series.seriesNumber}`}
        </div>
        {series.seriesDescription && <div className="truncate">{series.seriesDescription}</div>}
        {series.part && <div className="truncate text-zinc-300">{series.part}</div>}
        {isStillLoading(series, viewportId, info) && <div className="font-semibold text-amber-200">Series still loading</div>}
        {!!series.missing && <div className="font-semibold text-red-300">Incomplete: {series.missing} missing</div>}
      </div>
      {info && (
        <>
          <div className="absolute bottom-1.5 left-2">
            {info.imageCount > 0 && (
              <div>
                {series.isMultiFrame ? "Frame" : "Im"} {info.imageIndex + 1} / {info.imageCount}
              </div>
            )}
            {info.sliceLocation !== null && <div>Loc {info.sliceLocation.toFixed(1)} mm</div>}
          </div>
          <div className="absolute right-2 bottom-1.5 text-right">
            {info.windowWidth !== null && (
              <div>
                W {info.windowWidth} L {info.windowCenter}
              </div>
            )}
            <div>Zoom {(info.zoom * 100).toFixed(0)}%</div>
            {(info.rotation !== 0 || info.flipHorizontal || info.flipVertical || info.invert) && (
              <div className="text-zinc-300">
                {[info.rotation ? `${info.rotation}°` : null, info.flipHorizontal ? "Flip H" : null, info.flipVertical ? "Flip V" : null, info.invert ? "Inverted" : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
          </div>
          {o && (
            <>
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[13px] font-semibold text-amber-200" data-orientation="top">{o.top}</div>
              <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[13px] font-semibold text-amber-200" data-orientation="bottom">{o.bottom}</div>
              <div className="absolute top-1/2 left-1.5 -translate-y-1/2 text-[13px] font-semibold text-amber-200" data-orientation="left">{o.left}</div>
              <div className="absolute top-1/2 right-1.5 -translate-y-1/2 text-[13px] font-semibold text-amber-200" data-orientation="right">{o.right}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
