"use client";

import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { clampPanel, DEFAULT_PANES, PANEL_CLOSE } from "@/lib/dicom-viewer/state/panes";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { ResizeHandle } from "./ResizeHandle";
import { cx } from "./ui";

/** A side panel: drag its edge to resize it, or use the button on the edge to collapse it. */
export function SidePanel({ side, label, className, children }: { side: "left" | "right"; label: string; className?: string; children: ReactNode }) {
  const left = side === "left";
  const open = viewer.use((s) => (left ? s.leftOpen : s.rightOpen));
  const width = viewer.use((s) => (left ? s.leftWidth : s.rightWidth));
  const panel = useRef<HTMLElement>(null);
  const startWidth = useRef(width);
  const setOpen = (value: boolean) => viewer.set(left ? { leftOpen: value } : { rightOpen: value });
  const setWidth = (value: number) => {
    const s = viewer.get();
    const available = panel.current?.parentElement?.clientWidth ?? window.innerWidth;
    const other = left ? (s.rightOpen ? s.rightWidth : 0) : s.leftOpen ? s.leftWidth : 0;
    const next = clampPanel(value, available, other);
    viewer.set(left ? { leftWidth: next } : { rightWidth: next });
  };
  const towards = (pixels: number) => startWidth.current + (left ? pixels : -pixels);
  const name = label.toLowerCase();

  const toggle = (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
      title={`${open ? "Collapse" : "Expand"} ${name} (${left ? "[" : "]"})`}
      className="absolute top-1/2 left-1/2 z-10 flex h-12 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border border-white/15 bg-zinc-800 text-zinc-300 hover:bg-teal-600 hover:text-white focus-visible:outline-2 focus-visible:outline-teal-400"
    >
      {left === open ? <ChevronLeft className="size-3" /> : <ChevronRight className="size-3" />}
    </button>
  );
  const edge = open ? (
    <ResizeHandle
      orientation="vertical"
      label={`Resize ${name}`}
      className="relative z-30 w-1.5 shrink-0 bg-zinc-900"
      onStart={() => {
        startWidth.current = width;
      }}
      onMove={(pixels) => setWidth(towards(pixels))}
      onEnd={(pixels) => {
        if (towards(pixels) < PANEL_CLOSE) {
          setWidth(startWidth.current);
          setOpen(false);
        }
      }}
      onReset={() => setWidth(left ? DEFAULT_PANES.leftWidth : DEFAULT_PANES.rightWidth)}
    >
      {toggle}
    </ResizeHandle>
  ) : (
    <div className="relative z-30 w-4 shrink-0 bg-zinc-900">{toggle}</div>
  );
  // Collapsed panels stay mounted, so the series thumbnails and tabs are as they were.
  const content = (
    <aside ref={panel} aria-label={label} className={cx("min-w-0 shrink-0 overflow-hidden bg-[#111317]", className, !open && "hidden")} style={{ width, maxWidth: "45vw" }}>
      {children}
    </aside>
  );
  return left ? (
    <>
      {content}
      {edge}
    </>
  ) : (
    <>
      {edge}
      {content}
    </>
  );
}
