"use client";

import { useEffect, useRef, useState } from "react";
import { utilities } from "@cornerstonejs/core";
import { ImageOff } from "lucide-react";
import type { Series } from "@/lib/dicom-viewer/types/series";

/**
 * A thumbnail of the series' middle image, rendered by Cornerstone at low
 * priority and only once it scrolls into view.
 */
export function SeriesThumbnail({ series }: { series: Series }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "loading" | "done" | "failed">("waiting");
  const imageId = series.imageIds[Math.floor(series.imageIds.length / 2)];

  useEffect(() => {
    const el = box.current;
    if (!el || !imageId) return;
    let cancelled = false;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setState("loading");
      utilities
        .loadImageToCanvas({ canvas: canvas.current!, imageId, thumbnail: true })
        .then(() => !cancelled && setState("done"))
        .catch(() => !cancelled && setState("failed"));
    });
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [imageId]);

  return (
    <div ref={box} className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded bg-black ring-1 ring-white/10">
      <canvas ref={canvas} className="max-h-full max-w-full object-contain" style={{ width: 64, height: 64 }} aria-hidden />
      {state === "loading" && <span className="absolute inset-0 animate-pulse bg-white/5" />}
      {state === "failed" && <ImageOff className="absolute size-5 text-zinc-600" aria-label="No preview" />}
    </div>
  );
}
