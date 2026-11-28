"use client";

import { ChevronLeft, ChevronRight, Circle, Download, Eraser, MousePointer2, MoveUpRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { uploadOpinionImage } from "@/components/specialist/image-upload-form";
import { FormError } from "@/components/ui/field";

type Point = { x: number; y: number };
type Shape = { kind: "arrow" | "circle"; from: Point; to: Point };
type Tool = "none" | "arrow" | "circle";

type Props = {
  /** e.g. /api/staff/requests/{id}/scans/{scanId}/frames */
  framesUrl: string;
  frames: { id: string }[];
  seriesTitle: string;
  /** When set, annotated slices can be added to this assignment's draft opinion. */
  capture?: { assignmentId: string; backHref: string };
};

const COLOUR = "#ffd400";

/**
 * A simple slice viewer: scroll through a series, adjust brightness and contrast,
 * mark findings with arrows and circles, and (for specialists) add the annotated
 * slice to the opinion. Slices are rendered as PNGs by the server.
 */
export function ScanViewer({ framesUrl, frames, seriesTitle, capture }: Props) {
  const [index, setIndex] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [tool, setTool] = useState<Tool>("arrow");
  const [shapes, setShapes] = useState<Record<string, Shape[]>>({});
  const [draft, setDraft] = useState<Shape | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  const [findings, setFindings] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, HTMLImageElement>());

  const frame = frames[index];
  const frameShapes = frame ? (shapes[frame.id] ?? []) : [];
  const src = useCallback((id: string) => `${framesUrl}/${id}`, [framesUrl]);

  const load = useCallback(
    (id: string) => {
      let img = cache.current.get(id);
      if (!img) {
        img = new Image();
        img.src = src(id);
        cache.current.set(id, img);
      }
      return img;
    },
    [src],
  );

  // Load the current slice, and the ones either side so scrolling is smooth.
  useEffect(() => {
    if (!frame) return;
    setFailed(false);
    const img = load(frame.id);
    const done = () => setImage(img.naturalWidth > 0 ? img : null);
    const fail = () => {
      setImage(null);
      setFailed(true);
    };
    if (img.complete) (img.naturalWidth > 0 ? done : fail)();
    else {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", fail, { once: true });
    }
    for (const near of [index - 1, index + 1, index + 2]) {
      const f = frames[near];
      if (f) load(f.id);
    }
    setTitle(`${seriesTitle}, slice ${index + 1}`);
    return () => {
      img.removeEventListener("load", done);
      img.removeEventListener("error", fail);
    };
  }, [frame, frames, index, load, seriesTitle]);

  /** Where the image sits in the canvas (fitted, centred). */
  const layout = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return null;
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    return { scale, x: (canvas.width - w) / 2, y: (canvas.height - h) / 2, w, h };
  }, [image]);

  const drawShapes = (ctx: CanvasRenderingContext2D, list: Shape[], map: (p: Point) => Point, width: number) => {
    ctx.strokeStyle = COLOUR;
    ctx.fillStyle = COLOUR;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    for (const s of list) {
      const a = map(s.from);
      const b = map(s.to);
      ctx.beginPath();
      if (s.kind === "circle") {
        const rx = Math.abs(b.x - a.x) / 2;
        const ry = Math.abs(b.y - a.y) / 2;
        ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(rx, 1), Math.max(ry, 1), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const head = width * 4;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 7), b.y - head * Math.sin(angle - Math.PI / 7));
        ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 7), b.y - head * Math.sin(angle + Math.PI / 7));
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  // Draw: the slice with brightness and contrast, then the marks.
  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.clientWidth * ratio);
    canvas.height = Math.round(box.clientHeight * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const at = layout();
    if (!image || !at) return;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
    ctx.drawImage(image, at.x, at.y, at.w, at.h);
    ctx.filter = "none";
    const map = (p: Point) => ({ x: at.x + p.x * at.scale, y: at.y + p.y * at.scale });
    drawShapes(ctx, draft ? [...frameShapes, draft] : frameShapes, map, 2.5 * ratio);
  });

  useEffect(() => {
    const onResize = () => setBrightness((b) => b); // re-render to redraw at the new size
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const go = useCallback((delta: number) => setIndex((i) => Math.max(0, Math.min(frames.length - 1, i + delta))), [frames.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  /** Pointer position in image pixels. */
  const toImage = (event: React.PointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    const at = layout();
    if (!canvas || !at) return null;
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / rect.width;
    const x = ((event.clientX - rect.left) * ratio - at.x) / at.scale;
    const y = ((event.clientY - rect.top) * ratio - at.y) / at.scale;
    return { x: Math.max(0, Math.min(image!.naturalWidth, x)), y: Math.max(0, Math.min(image!.naturalHeight, y)) };
  };

  const finishShape = () => {
    if (!draft || !frame) return;
    if (Math.hypot(draft.to.x - draft.from.x, draft.to.y - draft.from.y) > 4) {
      setShapes((all) => ({ ...all, [frame.id]: [...(all[frame.id] ?? []), draft] }));
    }
    setDraft(null);
  };

  const captureSlice = async () => {
    if (!capture || !image || !frame) return;
    setSaving(true);
    setMessage(undefined);
    try {
      const out = document.createElement("canvas");
      out.width = image.naturalWidth;
      out.height = image.naturalHeight;
      const ctx = out.getContext("2d")!;
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.drawImage(image, 0, 0);
      ctx.filter = "none";
      drawShapes(ctx, frameShapes, (p) => p, Math.max(2, image.naturalWidth / 220));
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("The slice couldn't be captured");
      await uploadOpinionImage(capture.assignmentId, blob, title, findings, `slice-${index + 1}.png`);
      setFindings("");
      setMessage({ ok: true, text: "Added to your opinion." });
    } catch (error) {
      setMessage({ ok: false, text: (error as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const toolButton = (value: Tool, label: string, Icon: typeof MoveUpRight) => (
    <button
      type="button"
      onClick={() => setTool(value)}
      aria-pressed={tool === value}
      className={`flex h-[36px] items-center gap-[6px] rounded-[8px] border px-[10px] text-[13px] ${tool === value ? "border-action bg-selected text-action" : "border-line bg-white text-body hover:bg-subtle"}`}
    >
      <Icon size={16} strokeWidth={1.75} /> {label}
    </button>
  );

  if (frames.length === 0) return <p className="text-[14px] text-body">This series has no images.</p>;

  return (
    <div className="flex flex-col gap-[16px] lg:flex-row lg:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-[10px]">
        <div className="flex flex-wrap items-center gap-[8px]">
          {toolButton("none", "Look", MousePointer2)}
          {toolButton("arrow", "Arrow", MoveUpRight)}
          {toolButton("circle", "Circle", Circle)}
          <button
            type="button"
            onClick={() => frame && setShapes((all) => ({ ...all, [frame.id]: (all[frame.id] ?? []).slice(0, -1) }))}
            disabled={frameShapes.length === 0}
            className="flex h-[36px] items-center gap-[6px] rounded-[8px] border border-line bg-white px-[10px] text-[13px] text-body hover:bg-subtle disabled:opacity-40"
          >
            <RotateCcw size={16} strokeWidth={1.75} /> Undo
          </button>
          <button
            type="button"
            onClick={() => frame && setShapes((all) => ({ ...all, [frame.id]: [] }))}
            disabled={frameShapes.length === 0}
            className="flex h-[36px] items-center gap-[6px] rounded-[8px] border border-line bg-white px-[10px] text-[13px] text-body hover:bg-subtle disabled:opacity-40"
          >
            <Eraser size={16} strokeWidth={1.75} /> Clear
          </button>
          {frame && (
            <a href={`${src(frame.id)}?download`} className="ml-auto flex h-[36px] items-center gap-[6px] rounded-[8px] px-[10px] text-[13px] text-action hover:bg-subtle">
              <Download size={16} strokeWidth={1.75} /> DICOM file
            </a>
          )}
        </div>
        <div ref={boxRef} className="relative h-[min(70vh,720px)] w-full overflow-hidden rounded-[10px] bg-black">
          <canvas
            ref={canvasRef}
            aria-label={`${seriesTitle}, slice ${index + 1} of ${frames.length}`}
            className={`h-full w-full touch-none ${tool === "none" ? "cursor-default" : "cursor-crosshair"}`}
            onWheel={(e) => go(e.deltaY > 0 ? 1 : -1)}
            onPointerDown={(e) => {
              if (tool === "none") return;
              const p = toImage(e);
              if (!p) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraft({ kind: tool, from: p, to: p });
            }}
            onPointerMove={(e) => {
              if (!draft) return;
              const p = toImage(e);
              if (p) setDraft({ ...draft, to: p });
            }}
            onPointerUp={finishShape}
            onPointerCancel={() => setDraft(null)}
          />
          {failed && (
            <p className="absolute inset-0 flex items-center justify-center p-[24px] text-center text-[14px] leading-[21px] text-white/80">
              This slice can&apos;t be shown in the viewer (it&apos;s compressed or in colour). Download the DICOM file to open it in your own viewer.
            </p>
          )}
          <p className="pointer-events-none absolute top-[10px] left-[12px] text-[12px] leading-[18px] text-white/80">
            {seriesTitle} · slice {index + 1} / {frames.length}
          </p>
        </div>
        <div className="flex items-center gap-[10px]">
          <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous slice" className="flex size-[36px] items-center justify-center rounded-[8px] border border-line bg-white disabled:opacity-40">
            <ChevronLeft size={18} />
          </button>
          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            aria-label="Slice"
            className="flex-1 accent-[var(--color-action)]"
          />
          <button type="button" onClick={() => go(1)} disabled={index === frames.length - 1} aria-label="Next slice" className="flex size-[36px] items-center justify-center rounded-[8px] border border-line bg-white disabled:opacity-40">
            <ChevronRight size={18} />
          </button>
        </div>
        <p className="text-[12px] leading-[18px] text-muted">Scroll on the image or use the arrow keys to move between slices. Marks stay on the slice they were drawn on.</p>
      </div>

      <aside className="flex w-full flex-col gap-[16px] lg:w-[300px] lg:shrink-0">
        <section className="flex flex-col gap-[12px] rounded-[12px] border border-line bg-white p-[18px]">
          <h2 className="text-[15px] leading-[22px] font-semibold text-ink">Display</h2>
          <label className="flex flex-col gap-[4px] text-[13px] text-body">
            Brightness {brightness}%
            <input type="range" min={30} max={250} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="accent-[var(--color-action)]" />
          </label>
          <label className="flex flex-col gap-[4px] text-[13px] text-body">
            Contrast {contrast}%
            <input type="range" min={30} max={300} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="accent-[var(--color-action)]" />
          </label>
          <button
            type="button"
            onClick={() => {
              setBrightness(100);
              setContrast(100);
            }}
            className="self-start text-[13px] text-action hover:underline"
          >
            Reset
          </button>
        </section>
        {capture && (
          <section className="flex flex-col gap-[10px] rounded-[12px] border border-line bg-white p-[18px]">
            <h2 className="text-[15px] leading-[22px] font-semibold text-ink">Add this slice to your opinion</h2>
            <p className="text-[12px] leading-[18px] text-muted">Saves the slice as you see it, with your marks.</p>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label="Image title" className="h-[40px] rounded-[8px] border border-line px-[10px] text-[14px] text-ink" />
            <textarea value={findings} onChange={(e) => setFindings(e.target.value)} rows={3} placeholder="Findings (optional)" aria-label="Findings" className="rounded-[8px] border border-line p-[10px] text-[14px] text-ink" />
            {message && (message.ok ? <p className="text-[13px] leading-[20px] text-action">{message.text}</p> : <FormError message={message.text} />)}
            <button
              type="button"
              onClick={captureSlice}
              disabled={saving || !image || !title.trim()}
              className="h-[40px] rounded-[8px] bg-action px-[16px] text-[13px] font-medium text-white hover:bg-action-hover disabled:opacity-50"
            >
              {saving ? "Adding…" : "Add to opinion"}
            </button>
            <Link href={capture.backHref} className="text-[13px] text-action hover:underline">
              Back to the opinion
            </Link>
          </section>
        )}
      </aside>
    </div>
  );
}
