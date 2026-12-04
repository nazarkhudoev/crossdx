"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "./ui";

const KEY_STEP = 16;

/**
 * A divider between two areas. Drag it, move it with the arrow keys, or
 * double-click to restore the default sizes. `onMove` gets the distance from
 * where the drag started, so rounding never adds up.
 */
export function ResizeHandle({
  orientation,
  label,
  onStart,
  onMove,
  onEnd,
  onReset,
  className,
  style,
  children,
}: {
  /** "vertical" divides left from right. */
  orientation: "vertical" | "horizontal";
  label: string;
  onStart: () => void;
  onMove: (pixels: number) => void;
  onEnd?: (pixels: number) => void;
  onReset: () => void;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const from = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const vertical = orientation === "vertical";
  const at = (e: { clientX: number; clientY: number }) => (vertical ? e.clientX : e.clientY);
  const end = (pixels: number) => {
    if (from.current === null) return;
    from.current = null;
    setDragging(false);
    onEnd?.(pixels);
  };
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      title={`${label}: drag, or double-click to reset`}
      tabIndex={0}
      className={cx(
        "group/handle touch-none select-none focus-visible:outline-none",
        vertical ? "cursor-col-resize" : "cursor-row-resize",
        className,
      )}
      style={style}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as Element).closest("button")) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = at(e);
        setDragging(true);
        onStart();
      }}
      onPointerMove={(e) => from.current !== null && onMove(at(e) - from.current)}
      onPointerUp={(e) => end(at(e) - (from.current ?? at(e)))}
      onLostPointerCapture={() => end(0)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!(e.target as Element).closest("button")) onReset();
      }}
      onKeyDown={(e) => {
        const step = { [vertical ? "ArrowLeft" : "ArrowUp"]: -KEY_STEP, [vertical ? "ArrowRight" : "ArrowDown"]: KEY_STEP }[e.key];
        if (!step || e.target !== e.currentTarget) return;
        // The arrow keys otherwise scroll the images.
        e.preventDefault();
        e.stopPropagation();
        onStart();
        onMove(step);
      }}
    >
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute transition-colors group-hover/handle:bg-teal-400/80 group-focus-visible/handle:bg-teal-400",
          vertical ? "inset-y-0 left-1/2 w-0.5 -translate-x-1/2" : "inset-x-0 top-1/2 h-0.5 -translate-y-1/2",
          dragging && "bg-teal-400",
        )}
      />
      {children}
    </div>
  );
}
