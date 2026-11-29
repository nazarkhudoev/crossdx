"use client";

import { Axis3d, ChevronLeft, ClipboardPlus, Box, Camera, CircleHelp, Columns3, Download, FilePlus2, FolderOpen, Hand, Layers, Link2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Rotate3d, Square, SunMedium, X, ZoomIn } from "lucide-react";
import { MPR_VIEWPORT_IDS, seriesForViewport, viewer, type BlendMode } from "@/lib/dicom-viewer/state/viewer-state";
import { closeAll, setActiveTool, setBlend, setMode, setPreset3d, setSyncScroll } from "@/lib/dicom-viewer/viewer/actions";
import { orient3d, VOLUME_PRESETS_CT, VOLUME_PRESETS_MR } from "@/lib/dicom-viewer/viewer/volume-manager";
import { LayoutSelector } from "./LayoutSelector";
import { MeasurementToolbar } from "./MeasurementToolbar";
import { Menu, MenuItem, MenuLabel } from "./Menu";
import { ViewportControls } from "./ViewportControls";
import { Divider, ToolButton, cx } from "./ui";
import { exportMeasurements } from "./MeasurementPanel";
import { exportToCaseReport, exportScreenshot, exportOriginalImage, exportSeriesZip, exportDicomSr } from "./exports";
import { LAYOUTS } from "@/lib/dicom-viewer/types/viewport";
import Link from "next/link";

export function ViewerToolbar({ onOpenFiles, onOpenFolder }: { onOpenFiles: () => void; onOpenFolder: () => void }) {
  const s = viewer.use((x) => x);
  const hasImages = s.studies.length > 0;
  const activeSeries = seriesForViewport(s.activeViewportId);
  const targetSeries = s.mode === "standard" ? activeSeries : s.volumeSeriesKey ? s.series[s.volumeSeriesKey] : null;
  const canReconstruct = !!targetSeries?.reconstructable;
  const reason = targetSeries ? targetSeries.reconstructableReason : "Select a series first";
  const presets3d = targetSeries?.modality === "MR" ? VOLUME_PRESETS_MR : VOLUME_PRESETS_CT;
  const isStackMode = s.mode === "standard";
  const nav = (tool: Parameters<typeof setActiveTool>[0], label: string, key: string, icon: React.ReactNode, disabled = false) => (
    <ToolButton label={label} shortcut={key} active={s.activeTool === tool} disabled={!hasImages || disabled} onClick={() => setActiveTool(tool)}>
      {icon}
    </ToolButton>
  );
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-white/10 bg-zinc-950 px-2 py-1" role="toolbar" aria-label="Viewer tools">
      <ToolButton label={s.leftOpen ? "Hide series panel" : "Show series panel"} onClick={() => viewer.set({ leftOpen: !s.leftOpen })}>
        {s.leftOpen ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}
      </ToolButton>
      {s.source ? (
        <>
          <Link href={s.source.backHref} className="inline-flex h-8 items-center gap-1 rounded-md px-1.5 text-[13px] text-zinc-300 hover:bg-white/10 hover:text-white" title={s.source.backLabel}>
            <ChevronLeft className="size-4" /> {s.source.backLabel}
          </Link>
          <span className="mr-1 ml-1 max-w-64 truncate text-[13px] font-semibold text-zinc-100" title={s.source.title}>
            {s.source.title}
          </span>
        </>
      ) : (
        <>
          <span className="mr-1 ml-1 text-[13px] font-semibold text-zinc-100">
            CrossDx <span className="font-normal text-zinc-400">DICOM Viewer</span>
          </span>
          <ToolButton label="Open files" onClick={onOpenFiles}>
            <FilePlus2 className="size-4" />
          </ToolButton>
          <ToolButton label="Open folder" onClick={onOpenFolder}>
            <FolderOpen className="size-4" />
          </ToolButton>
          <ToolButton label="Close all images" disabled={!hasImages} onClick={closeAll}>
            <X className="size-4" />
          </ToolButton>
        </>
      )}
      <Divider />
      {nav("WindowLevel", "Window / level", "W", <SunMedium className="size-4" />, s.activeViewportId === MPR_VIEWPORT_IDS.volume3d)}
      {nav("Pan", "Pan", "P", <Hand className="size-4" />)}
      {nav("Zoom", "Zoom", "Z", <ZoomIn className="size-4" />)}
      {nav("StackScroll", "Scroll through images", "S", <Layers className="size-4" />)}
      {nav("PlanarRotate", "Free rotate", "", <Rotate3d className="size-4" />, !isStackMode)}
      {s.mode === "3d" && nav("TrackballRotate", "Rotate 3D", "", <Axis3d className="size-4" />)}
      <Divider />
      <MeasurementToolbar />
      <Divider />
      <ViewportControls />
      <Divider />
      <LayoutSelector />
      <div className="flex items-center rounded-md bg-white/5 p-0.5" role="group" aria-label="Viewing mode">
        {(
          [
            ["standard", "2D", <Square key="i" className="size-3.5" />],
            ["mpr", "MPR", <Columns3 key="i" className="size-3.5" />],
            ["3d", "3D", <Box key="i" className="size-3.5" />],
          ] as const
        ).map(([mode, label, icon]) => (
          <button
            key={mode}
            type="button"
            disabled={!hasImages || (mode !== "standard" && !canReconstruct)}
            title={mode === "standard" ? "2D viewing" : canReconstruct ? `${label} of ${targetSeries?.seriesDescription || "this series"}` : `${label} unavailable: ${reason}`}
            onClick={() => setMode(mode)}
            aria-pressed={s.mode === mode}
            className={cx(
              "inline-flex h-7 items-center gap-1 rounded px-2 text-[12px] disabled:cursor-not-allowed disabled:opacity-35",
              s.mode === mode ? "bg-teal-500/25 text-teal-100" : "text-zinc-300 hover:bg-white/10",
            )}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>
      {s.mode !== "standard" && (
        <div className="flex items-center gap-1 pl-1 text-[12px] text-zinc-300">
          <label className="flex items-center gap-1" title="Projection over a slab of the volume">
            <select
              value={s.blendMode}
              onChange={(e) => setBlend(e.target.value as BlendMode)}
              className="h-7 rounded border border-white/10 bg-zinc-900 px-1 text-[12px] text-zinc-100"
              aria-label="Projection"
            >
              <option value="composite">Single slice</option>
              <option value="mip">MIP (maximum)</option>
              <option value="minip">MinIP (minimum)</option>
              <option value="average">Average</option>
            </select>
          </label>
          {s.blendMode !== "composite" && (
            <label className="flex items-center gap-1">
              Slab
              <input
                type="number"
                min={1}
                max={500}
                value={s.slabThickness}
                onChange={(e) => setBlend(s.blendMode, Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
                className="h-7 w-14 rounded border border-white/10 bg-black/40 px-1 text-right tabular-nums"
                aria-label="Slab thickness in millimetres"
              />
              mm
            </label>
          )}
        </div>
      )}
      {s.mode === "3d" && (
        <>
          <Menu label={s.preset3d} title="3D rendering preset">
            {(close) => (
              <>
                <MenuLabel>Rendering preset</MenuLabel>
                {presets3d.map((p) => (
                  <MenuItem key={p} active={p === s.preset3d} onClick={() => (setPreset3d(p), close())}>
                    {p}
                  </MenuItem>
                ))}
              </>
            )}
          </Menu>
          <Menu label="View" title="3D view direction">
            {(close) =>
              (["anterior", "posterior", "left", "right", "superior", "inferior"] as const).map((d) => (
                <MenuItem key={d} onClick={() => (orient3d(MPR_VIEWPORT_IDS.volume3d, d), close())}>
                  {d[0]!.toUpperCase() + d.slice(1)}
                </MenuItem>
              ))
            }
          </Menu>
        </>
      )}
      <ToolButton label="Synchronise scrolling between viewports" active={s.syncScroll} disabled={!isStackMode || !hasImages} onClick={() => setSyncScroll(!s.syncScroll)}>
        <Link2 className="size-4" />
      </ToolButton>
      <Divider />
      {s.source?.capture && (
        <Menu
          primary
          wide
          label={s.source.capture.label}
          icon={<ClipboardPlus className="size-4" />}
          disabled={!hasImages}
          title="Add the selected viewport or the whole layout, with measurements, to your case report"
        >
          {(close) => {
            const activeShown = s.mode !== "standard" || !!activeSeries;
            const layoutCells = s.mode === "standard" ? LAYOUTS[s.layout].rows * LAYOUTS[s.layout].columns : s.mode === "mpr" ? 3 : 4;
            return (
              <>
                <MenuLabel>Add to your case report</MenuLabel>
                <MenuItem disabled={!activeShown} onClick={() => (void exportToCaseReport("viewport"), close())}>
                  <Square className="size-3.5" /> Selected viewport
                </MenuItem>
                <MenuItem disabled={layoutCells < 2} hint={s.mode === "standard" ? LAYOUTS[s.layout].label : s.mode === "mpr" ? "MPR" : "3D"} onClick={() => (void exportToCaseReport("layout"), close())}>
                  <Columns3 className="size-3.5" /> Whole layout
                </MenuItem>
              </>
            );
          }}
        </Menu>
      )}
      <Menu label="Export" icon={<Download className="size-4" />} disabled={!hasImages} wide>
        {(close) => (
          <>
            <MenuLabel>Active viewport</MenuLabel>
            <MenuItem onClick={() => (void exportScreenshot(true), close())}>
              <Camera className="size-3.5" /> PNG with measurements and details
            </MenuItem>
            <MenuItem onClick={() => (void exportScreenshot(false), close())}>
              <Camera className="size-3.5" /> PNG of the image only
            </MenuItem>
            <MenuLabel>Measurements</MenuLabel>
            <MenuItem disabled={!s.measurements.length} onClick={() => (exportMeasurements("csv"), close())}>
              Measurements as CSV
            </MenuItem>
            <MenuItem disabled={!s.measurements.length} onClick={() => (exportMeasurements("json"), close())}>
              Measurements as JSON
            </MenuItem>
            <MenuItem disabled={!s.measurements.length} onClick={() => (void exportDicomSr(), close())}>
              Measurements as DICOM SR
            </MenuItem>
            {(!s.source || s.source.allowOriginalDownload) && (
              <>
                <MenuLabel>Original files (unchanged)</MenuLabel>
                <MenuItem disabled={!isStackMode || !activeSeries} onClick={() => (exportOriginalImage(), close())}>
                  Current image (.dcm)
                </MenuItem>
                <MenuItem disabled={!activeSeries && !targetSeries} onClick={() => (void exportSeriesZip(), close())}>
                  Whole series (.zip)
                </MenuItem>
              </>
            )}
          </>
        )}
      </Menu>
      <div className="ml-auto flex items-center">
        <ToolButton label="Keyboard shortcuts" shortcut="?" onClick={() => viewer.set({ showHelp: true })}>
          <CircleHelp className="size-4" />
        </ToolButton>
        <ToolButton label={s.rightOpen ? "Hide details panel" : "Show details panel"} onClick={() => viewer.set({ rightOpen: !s.rightOpen })}>
          {s.rightOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
        </ToolButton>
      </div>
    </header>
  );
}
