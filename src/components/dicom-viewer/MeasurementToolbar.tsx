"use client";

import { ArrowUpRight, Circle, Crosshair, Lasso, MoveDiagonal2, Pipette, Ruler, Square, Triangle, TriangleRight, Type, Ellipsis } from "lucide-react";
import type { ToolName } from "@/lib/dicom-viewer/types/viewport";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { setActiveTool } from "@/lib/dicom-viewer/viewer/actions";
import { ToolButton } from "./ui";

const TOOLS: { tool: ToolName; label: string; icon: React.ReactNode }[] = [
  { tool: "Length", label: "Length", icon: <Ruler className="size-4" /> },
  { tool: "Bidirectional", label: "Bidirectional (long and short axis)", icon: <MoveDiagonal2 className="size-4" /> },
  { tool: "Angle", label: "Angle", icon: <TriangleRight className="size-4" /> },
  { tool: "CobbAngle", label: "Cobb angle", icon: <Triangle className="size-4" /> },
  { tool: "RectangleROI", label: "Rectangle ROI", icon: <Square className="size-4" /> },
  { tool: "EllipticalROI", label: "Ellipse ROI", icon: <Ellipsis className="size-4" /> },
  { tool: "CircleROI", label: "Circle ROI", icon: <Circle className="size-4" /> },
  { tool: "PlanarFreehandROI", label: "Freehand ROI", icon: <Lasso className="size-4" /> },
  { tool: "ArrowAnnotate", label: "Arrow annotation", icon: <ArrowUpRight className="size-4" /> },
  { tool: "Label", label: "Text annotation", icon: <Type className="size-4" /> },
  { tool: "Probe", label: "Probe (pixel value)", icon: <Pipette className="size-4" /> },
];

export function MeasurementToolbar() {
  const activeTool = viewer.use((s) => s.activeTool);
  const mode = viewer.use((s) => s.mode);
  const hasImages = viewer.use((s) => s.studies.length > 0);
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Measurement tools">
      {TOOLS.map((t) => (
        <ToolButton key={t.tool} label={t.label} active={activeTool === t.tool} disabled={!hasImages} onClick={() => setActiveTool(t.tool)}>
          {t.icon}
        </ToolButton>
      ))}
      <ToolButton
        label="Crosshairs (MPR)"
        active={activeTool === "Crosshairs"}
        disabled={mode === "standard"}
        onClick={() => setActiveTool("Crosshairs")}
        title={mode === "standard" ? "Crosshairs work in MPR and 3D modes" : "Crosshairs"}
      >
        <Crosshair className="size-4" />
      </ToolButton>
    </div>
  );
}
