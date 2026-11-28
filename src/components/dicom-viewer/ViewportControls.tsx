"use client";

import { useEffect, useState } from "react";
import { Contrast, FlipHorizontal2, FlipVertical2, Maximize, RefreshCcw, RotateCcw, RotateCw, Scan, SunMedium } from "lucide-react";
import { seriesForViewport, viewportInfo, viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { actualSize, fitToWindow, flip, resetAll, resetCamera, rotateBy, setWindow, toggleInvert, WINDOW_PRESETS } from "@/lib/dicom-viewer/viewer/viewport-manager";
import { Menu, MenuItem, MenuLabel } from "./Menu";
import { ToolButton } from "./ui";

/** Image manipulation for the active viewport. */
export function ViewportControls() {
  const id = viewer.use((s) => s.activeViewportId);
  const mode = viewer.use((s) => s.mode);
  const info = viewportInfo.use(id);
  viewer.use((s) => s.cells);
  const series = seriesForViewport(id);
  const disabled = !series || !info || id === "dv-3d";
  const is3d = id === "dv-3d";
  const isCT = series?.modality === "CT";
  const [ww, setWw] = useState("");
  const [wc, setWc] = useState("");
  useEffect(() => {
    setWw(info?.windowWidth?.toString() ?? "");
    setWc(info?.windowCenter?.toString() ?? "");
  }, [info?.windowWidth, info?.windowCenter]);
  const apply = () => {
    const w = Number(ww);
    const c = Number(wc);
    if (Number.isFinite(w) && w > 0 && Number.isFinite(c)) setWindow(id, w, c);
  };
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Image adjustments">
      <ToolButton label="Invert" shortcut="I" disabled={disabled} active={info?.invert} onClick={() => toggleInvert(id)}>
        <Contrast className="size-4" />
      </ToolButton>
      <ToolButton label="Flip horizontally" disabled={disabled} active={info?.flipHorizontal} onClick={() => flip(id, "horizontal")}>
        <FlipHorizontal2 className="size-4" />
      </ToolButton>
      <ToolButton label="Flip vertically" disabled={disabled} active={info?.flipVertical} onClick={() => flip(id, "vertical")}>
        <FlipVertical2 className="size-4" />
      </ToolButton>
      <ToolButton label="Rotate 90° left" disabled={disabled || mode !== "standard"} onClick={() => rotateBy(id, -90)}>
        <RotateCcw className="size-4" />
      </ToolButton>
      <ToolButton label="Rotate 90° right" disabled={disabled || mode !== "standard"} onClick={() => rotateBy(id, 90)}>
        <RotateCw className="size-4" />
      </ToolButton>
      <ToolButton label="Fit to window" shortcut="F" disabled={!series || !info} onClick={() => fitToWindow(id)}>
        <Scan className="size-4" />
      </ToolButton>
      <ToolButton label="Actual size (1 image pixel per screen pixel)" disabled={disabled} onClick={() => actualSize(id)}>
        <Maximize className="size-4" />
      </ToolButton>
      <Menu label="Reset" icon={<RefreshCcw className="size-4" />} disabled={!series || !info} title="Reset (R resets everything)">
        {(close) => (
          <>
            <MenuItem onClick={() => (resetCamera(id), close())}>Reset view (zoom, pan, rotation, flips)</MenuItem>
            <MenuItem hint="R" onClick={() => (resetAll(id), close())} disabled={is3d}>
              Reset image (also window and invert)
            </MenuItem>
          </>
        )}
      </Menu>
      <span aria-hidden className="mx-1 h-6 w-px bg-white/10" />
      <Menu label="Window" icon={<SunMedium className="size-4" />} disabled={disabled} title="Window presets" wide>
        {(close) => (
          <>
            <MenuLabel>CT presets (W / L in HU)</MenuLabel>
            {WINDOW_PRESETS.map((p) => (
              <MenuItem key={p.id} disabled={!isCT} hint={`${p.width} / ${p.center}`} onClick={() => (setWindow(id, p.width, p.center), close())}>
                {p.label}
              </MenuItem>
            ))}
            {!isCT && <p className="px-2 py-1 text-[11px] text-zinc-500">Presets use Hounsfield units, so they apply to CT only. Drag with the window tool, or type values.</p>}
          </>
        )}
      </Menu>
      <form
        className="flex items-center gap-1 text-[11px] text-zinc-400"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <label className="flex items-center gap-1">
          W
          <input value={ww} onChange={(e) => setWw(e.target.value)} onBlur={apply} disabled={disabled} inputMode="decimal" className="h-7 w-14 rounded border border-white/10 bg-black/40 px-1.5 text-right text-[12px] text-zinc-100 tabular-nums disabled:opacity-40" aria-label="Window width" />
        </label>
        <label className="flex items-center gap-1">
          L
          <input value={wc} onChange={(e) => setWc(e.target.value)} onBlur={apply} disabled={disabled} inputMode="decimal" className="h-7 w-14 rounded border border-white/10 bg-black/40 px-1.5 text-right text-[12px] text-zinc-100 tabular-nums disabled:opacity-40" aria-label="Window level (centre)" />
        </label>
        <button type="submit" hidden />
      </form>
    </div>
  );
}
