import * as csTools from "@cornerstonejs/tools";
import type { ToolName } from "../types/viewport";

/*
 * Tools come from Cornerstone3D Tools. Three tool groups, because a viewport
 * belongs to exactly one:
 *  - stack: the 2D grid (measurement tools, window/level, scroll)
 *  - mpr: axial/coronal/sagittal of a volume (adds crosshairs)
 *  - volume3d: the 3D rendering (rotate, zoom, pan)
 * Mouse: left = selected tool, middle = pan, right = zoom, wheel = scroll,
 * Ctrl + wheel = zoom.
 */

const {
  ToolGroupManager,
  Enums: { MouseBindings, KeyboardBindings },
} = csTools;

export const STACK_GROUP = "dv-stack";
export const MPR_GROUP = "dv-mpr";
export const VOLUME3D_GROUP = "dv-3d";

export const ANNOTATION_TOOLS: ToolName[] = [
  "Length",
  "Bidirectional",
  "Angle",
  "CobbAngle",
  "RectangleROI",
  "EllipticalROI",
  "CircleROI",
  "PlanarFreehandROI",
  "ArrowAnnotate",
  "Label",
  "Probe",
];

const TOOL_CLASSES: Record<string, { toolName: string }> = {
  WindowLevel: csTools.WindowLevelTool,
  Zoom: csTools.ZoomTool,
  Pan: csTools.PanTool,
  StackScroll: csTools.StackScrollTool,
  PlanarRotate: csTools.PlanarRotateTool,
  Length: csTools.LengthTool,
  Bidirectional: csTools.BidirectionalTool,
  Angle: csTools.AngleTool,
  CobbAngle: csTools.CobbAngleTool,
  RectangleROI: csTools.RectangleROITool,
  EllipticalROI: csTools.EllipticalROITool,
  CircleROI: csTools.CircleROITool,
  PlanarFreehandROI: csTools.PlanarFreehandROITool,
  ArrowAnnotate: csTools.ArrowAnnotateTool,
  Label: csTools.LabelTool,
  Probe: csTools.ProbeTool,
  Crosshairs: csTools.CrosshairsTool,
  TrackballRotate: csTools.TrackballRotateTool,
  OrientationMarker: csTools.OrientationMarkerTool,
};

/** Text for arrow and text annotations comes from a prompt the viewer shows. */
export type TextPrompt = (initial?: string, options?: { label?: string; action?: string }) => Promise<string | null>;
let textPrompt: TextPrompt = async () => null;
export function setTextPrompt(fn: TextPrompt) {
  textPrompt = fn;
}
/** Asks for a line of text in the viewer's own dialog. */
export const askText: TextPrompt = (initial, options) => textPrompt(initial, options);

let registered = false;
export function registerTools() {
  if (registered) return;
  registered = true;
  for (const Tool of Object.values(TOOL_CLASSES)) csTools.addTool(Tool as never);
}

const textCallbacks = {
  getTextCallback: (done: (text: string) => void) => void textPrompt().then((t) => done(t ?? "")),
  changeTextCallback: (_data: unknown, _event: unknown, done: (text: string) => void) => void textPrompt().then((t) => t !== null && done(t)),
};

function makeGroup(id: string, tools: string[]) {
  const existing = ToolGroupManager.getToolGroup(id);
  if (existing) return existing;
  const group = ToolGroupManager.createToolGroup(id)!;
  for (const name of tools) {
    if (name === "ArrowAnnotate") group.addTool(name, textCallbacks);
    else if (name === "Label") group.addTool(name, textCallbacks);
    else if (name === "Crosshairs")
      group.addTool(name, {
        getReferenceLineColor: (viewportId: string) =>
          ({ "dv-mpr-axial": "rgb(239, 68, 68)", "dv-mpr-coronal": "rgb(34, 197, 94)", "dv-mpr-sagittal": "rgb(234, 179, 8)" })[viewportId] ?? "rgb(200,200,200)",
        getReferenceLineControllable: () => true,
        getReferenceLineDraggableRotatable: () => true,
        getReferenceLineSlabThicknessControlsOn: () => true,
      });
    else if (name === "StackScroll") group.addTool(name, { invert: false, loop: false });
    else group.addTool(name);
  }
  return group;
}

function baseBindings(group: csTools.Types.IToolGroup, scroll: boolean) {
  group.setToolActive("Pan", { bindings: [{ mouseButton: MouseBindings.Auxiliary }] });
  group.setToolActive("Zoom", { bindings: [{ mouseButton: MouseBindings.Secondary }, { mouseButton: MouseBindings.Wheel, modifierKey: KeyboardBindings.Ctrl }] });
  if (scroll) group.setToolActive("StackScroll", { bindings: [{ mouseButton: MouseBindings.Wheel }] });
}

export function ensureToolGroups() {
  const stack = makeGroup(STACK_GROUP, ["WindowLevel", "Zoom", "Pan", "StackScroll", "PlanarRotate", ...ANNOTATION_TOOLS]);
  if (!stack.getActivePrimaryMouseButtonTool()) {
    baseBindings(stack, true);
    for (const t of ANNOTATION_TOOLS) stack.setToolPassive(t);
    stack.setToolActive("WindowLevel", { bindings: [{ mouseButton: MouseBindings.Primary }] });
  }
  const mpr = makeGroup(MPR_GROUP, ["WindowLevel", "Zoom", "Pan", "StackScroll", "Crosshairs", ...ANNOTATION_TOOLS]);
  if (!mpr.getActivePrimaryMouseButtonTool()) {
    baseBindings(mpr, true);
    for (const t of ANNOTATION_TOOLS) mpr.setToolPassive(t);
    mpr.setToolActive("Crosshairs", { bindings: [{ mouseButton: MouseBindings.Primary }] });
  }
  const v3d = makeGroup(VOLUME3D_GROUP, ["TrackballRotate", "Zoom", "Pan", "OrientationMarker"]);
  if (!v3d.getActivePrimaryMouseButtonTool()) {
    baseBindings(v3d, false);
    v3d.setToolActive("Zoom", { bindings: [{ mouseButton: MouseBindings.Wheel }] });
    v3d.setToolActive("TrackballRotate", { bindings: [{ mouseButton: MouseBindings.Primary }] });
    v3d.setToolEnabled("OrientationMarker");
  }
  return { stack, mpr, v3d };
}

/** Which tools each group offers for the left mouse button. */
export const GROUP_TOOLS: Record<string, ToolName[]> = {
  [STACK_GROUP]: ["WindowLevel", "Zoom", "Pan", "StackScroll", "PlanarRotate", ...ANNOTATION_TOOLS],
  [MPR_GROUP]: ["WindowLevel", "Zoom", "Pan", "StackScroll", "Crosshairs", ...ANNOTATION_TOOLS],
  [VOLUME3D_GROUP]: ["TrackballRotate", "Zoom", "Pan"],
};

/** Binds a tool to the left mouse button in a group, keeping the middle/right/wheel bindings. */
export function setPrimaryTool(groupId: string, tool: ToolName) {
  const group = ToolGroupManager.getToolGroup(groupId);
  if (!group || !GROUP_TOOLS[groupId]?.includes(tool)) return false;
  const current = group.getActivePrimaryMouseButtonTool();
  if (current === tool) return true;
  if (current) group.setToolPassive(current);
  group.setToolActive(tool, { bindings: [{ mouseButton: MouseBindings.Primary }] });
  return true;
}

export function primaryTool(groupId: string): string | undefined {
  return ToolGroupManager.getToolGroup(groupId)?.getActivePrimaryMouseButtonTool();
}
