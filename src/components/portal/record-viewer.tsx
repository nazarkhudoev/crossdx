"use client";

import { ChevronDown, Maximize, Minus, Plus, RotateCw } from "lucide-react";
import { useRef, useState } from "react";

const ZOOMS = [50, 75, 100, 125, 150, 200];

type Props = { fileUrl: string; mimeType: string; title: string; pageCount: number | null };

/** Document preview with the dark toolbar: zoom, rotate (images) and full screen. */
export function RecordViewer({ fileUrl, mimeType, title, pageCount }: Props) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const isPdf = mimeType === "application/pdf";

  const step = (direction: 1 | -1) => {
    const index = ZOOMS.indexOf(zoom) + direction;
    const next = ZOOMS[index];
    if (next) setZoom(next);
  };

  const toolButton = "flex size-[26px] items-center justify-center rounded-[4px] text-white hover:bg-white/10 disabled:opacity-40";

  return (
    <div ref={frame} className="flex flex-col bg-viewer-canvas">
      <div className="flex h-[48px] shrink-0 items-center justify-between bg-viewer px-[24px]">
        <p className="flex items-center gap-[8px] text-[12px] text-[#dfe7e2]">
          <span className="flex h-[26px] w-[30px] items-center justify-center rounded-[4px] border border-[#73837a] text-white">1</span>
          / {pageCount ?? 1}
        </p>
        <div className="flex items-center gap-[10px]">
          <button type="button" aria-label="Zoom out" disabled={zoom === ZOOMS[0]} onClick={() => step(-1)} className={toolButton}>
            <Minus size={16} strokeWidth={1.75} />
          </button>
          <label className="relative flex items-center text-[12px] text-white">
            <select
              aria-label="Zoom level"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="field-reset py-[4px] pr-[18px] pl-[4px] text-white [&>option]:text-ink"
            >
              {ZOOMS.map((value) => (
                <option key={value} value={value}>
                  {value}%
                </option>
              ))}
            </select>
            <ChevronDown size={12} strokeWidth={2} className="pointer-events-none absolute right-0" />
          </label>
          <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)} className={toolButton}>
            <Plus size={16} strokeWidth={1.75} />
          </button>
        </div>
        <div className="flex items-center gap-[12px]">
          <button
            type="button"
            aria-label="Rotate"
            disabled={isPdf}
            title={isPdf ? "Rotation is available for images" : undefined}
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className={toolButton}
          >
            <RotateCw size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Full screen"
            onClick={() => (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())}
            className={toolButton}
          >
            <Maximize size={18} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-[16px] sm:p-[28px]">
        {isPdf ? (
          <iframe
            // The built-in PDF viewer reads its zoom from the URL fragment.
            key={zoom}
            src={`${fileUrl}#toolbar=0&navpanes=0&zoom=${zoom}`}
            title={title}
            className="h-[720px] w-full bg-white shadow-paper [div:fullscreen_&]:h-[calc(100vh-104px)]"
          />
        ) : (
          <div className="flex min-h-[480px] items-start justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file behind an authorized route */}
            <img
              src={fileUrl}
              alt={title}
              style={{ width: `${zoom}%`, maxWidth: "none", transform: `rotate(${rotation}deg)` }}
              className="bg-white shadow-paper transition-transform"
            />
          </div>
        )}
      </div>
    </div>
  );
}
