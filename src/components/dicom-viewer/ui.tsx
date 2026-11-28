"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Small building blocks for the dark viewer interface. */

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function ToolButton({
  active,
  label,
  shortcut,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; label: string; shortcut?: string; children: ReactNode }) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cx(
        "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 text-[13px] transition-colors",
        "text-zinc-300 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-400",
        active && "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/50 hover:bg-teal-500/25 hover:text-teal-100",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Divider() {
  return <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/10" />;
}

export function PanelHeading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3">
      <h2 className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">{children}</h2>
      {action}
    </div>
  );
}

export function formatDate(da: string | null) {
  if (!da || !/^\d{8}$/.test(da)) return da ?? null;
  return `${da.slice(0, 4)}-${da.slice(4, 6)}-${da.slice(6, 8)}`;
}

export function formatTime(tm: string | null) {
  if (!tm) return null;
  const m = /^(\d{2})(\d{2})?(\d{2})?/.exec(tm);
  if (!m) return tm;
  return [m[1], m[2], m[3]].filter(Boolean).join(":");
}

/** DICOM person names use ^ between components. */
export function formatName(pn: string | null) {
  if (!pn) return null;
  const [family, given, middle, prefix, suffix] = pn.split("=")[0]!.split("^");
  const rest = [prefix, given, middle, suffix].filter(Boolean).join(" ");
  return family && rest ? `${family}, ${rest}` : family || rest || null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
