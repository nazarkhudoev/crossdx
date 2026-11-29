"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "./ui";

/** A toolbar drop-down. Closes on outside click, Escape, or choosing an item. */
export function Menu({
  label,
  icon,
  children,
  disabled,
  title,
  wide,
  primary,
}: {
  label: ReactNode;
  icon?: ReactNode;
  children: (close: () => void) => ReactNode;
  disabled?: boolean;
  title?: string;
  wide?: boolean;
  /** The highlighted (teal) button style, for the page's main action. */
  primary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        disabled={disabled}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cx(
          "inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-35",
          primary ? "bg-teal-600 font-medium text-white hover:bg-teal-500" : "text-zinc-300 hover:bg-white/10 hover:text-white",
          open && (primary ? "bg-teal-500" : "bg-white/10 text-white"),
        )}
      >
        {icon}
        <span className="whitespace-nowrap">{label}</span>
        <ChevronDown className="size-3 opacity-60" />
      </button>
      {open && (
        <div role="menu" className={cx("absolute top-full left-0 z-50 mt-1 rounded-md border border-white/10 bg-zinc-900 p-1 shadow-xl", wide ? "w-72" : "w-56")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, children, hint, disabled, active }: { onClick: () => void; children: ReactNode; hint?: ReactNode; disabled?: boolean; active?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left text-[13px] text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
        active && "text-teal-200",
      )}
    >
      <span className="flex items-center gap-2">{children}</span>
      {hint && <span className="text-[11px] text-zinc-500">{hint}</span>}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2 pt-1.5 pb-1 text-[10.5px] font-semibold tracking-wider text-zinc-500 uppercase">{children}</div>;
}
