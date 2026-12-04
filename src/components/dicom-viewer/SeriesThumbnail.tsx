"use client";

import { useEffect, useRef, useState } from "react";
import { utilities } from "@cornerstonejs/core";
import { ImageOff } from "lucide-react";
import type { Series } from "@/lib/dicom-viewer/types/series";

const SIZE = 64;
const PIXELS = SIZE * 2;

/**
 * A thumbnail of the series' middle image, rendered by Cornerstone at low
 * priority once it scrolls into view. It is drawn off screen and copied in
 * finished, so it never blanks; while a series is still arriving it keeps its
 * first picture and is drawn again only once the series is complete.
 */
export function SeriesThumbnail({ series }: { series: Series }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const drawn = useRef<string | null>(null);
  const [state, setState] = useState<"waiting" | "loading" | "done" | "failed">("waiting");
  const middle = series.imageIds[Math.floor(series.imageIds.length / 2)];
  const imageId = drawn.current && series.loading ? drawn.current : middle;

  useEffect(() => {
    const el = box.current;
    if (!el || !imageId || imageId === drawn.current) return;
    let cancelled = false;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      if (!drawn.current) setState("loading");
      const offscreen = document.createElement("canvas");
      offscreen.width = PIXELS;
      offscreen.height = PIXELS;
      utilities
        .loadImageToCanvas({ canvas: offscreen, imageId, thumbnail: true })
        .then(() => {
          const target = canvas.current;
          if (cancelled || !target) return;
          const ctx = target.getContext("2d")!;
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, PIXELS, PIXELS);
          const scale = Math.min(PIXELS / offscreen.width, PIXELS / offscreen.height);
          const w = offscreen.width * scale;
          const h = offscreen.height * scale;
          ctx.drawImage(offscreen, (PIXELS - w) / 2, (PIXELS - h) / 2, w, h);
          drawn.current = imageId;
          setState("done");
        })
        .catch(() => !cancelled && !drawn.current && setState("failed"));
    });
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [imageId]);

  return (
    <div ref={box} className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded bg-black ring-1 ring-white/10">
      <canvas ref={canvas} width={PIXELS} height={PIXELS} style={{ width: SIZE, height: SIZE }} aria-hidden />
      {state === "loading" && <span className="absolute inset-0 animate-pulse bg-white/5" />}
      {state === "failed" && <ImageOff className="absolute size-5 text-zinc-600" aria-label="No preview" />}
    </div>
  );
}
