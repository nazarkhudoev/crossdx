import { annotation, cancelActiveManipulations } from "@cornerstonejs/tools";
import type { ToolName } from "../types/viewport";
import { viewer } from "../state/viewer-state";
import { setActiveTool, setLayout, toggleCine, toggleMaximize } from "./actions";
import { fitToWindow, getViewport, jumpToIndex, resetAll, scrollBy, sliceIndex, toggleInvert } from "./viewport-manager";
import { removeMeasurement } from "./measurements";
import { MPR_GROUP, STACK_GROUP, VOLUME3D_GROUP, primaryTool, setPrimaryTool } from "./tool-manager";

/*
 * Keyboard shortcuts. Ignored while the user is typing in a field, and when a
 * modifier (other than Shift) is held, so browser shortcuts keep working.
 */

export const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Mouse wheel / ↑ ↓", action: "Previous / next image" },
  { keys: "Page Up / Page Down", action: "Back / forward 10 images" },
  { keys: "Home / End", action: "First / last image" },
  { keys: "Ctrl + wheel", action: "Zoom" },
  { keys: "Space + drag", action: "Pan" },
  { keys: "Right-drag / middle-drag", action: "Zoom / pan" },
  { keys: "W", action: "Window / level tool" },
  { keys: "Z", action: "Zoom tool" },
  { keys: "P", action: "Pan tool" },
  { keys: "S", action: "Scroll tool" },
  { keys: "R", action: "Reset image" },
  { keys: "I", action: "Invert" },
  { keys: "F", action: "Fit to window" },
  { keys: "C", action: "Play / pause cine" },
  { keys: "M or double-click", action: "Maximise / restore viewport" },
  { keys: "[ and ]", action: "Collapse / expand the left and right panels" },
  { keys: "1 / 2 / 4", action: "Layout 1×1 / 1×2 / 2×2" },
  { keys: "Delete", action: "Delete the selected measurement" },
  { keys: "Esc", action: "Cancel drawing, restore layout, close panels" },
  { keys: "?", action: "Show this list" },
];

const TOOL_KEYS: Record<string, ToolName> = { w: "WindowLevel", z: "Zoom", p: "Pan", s: "StackScroll" };

export function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["button", "checkbox", "radio", "range", "submit", "reset", "file"].includes(type);
  }
  return false;
}

let spacePanSaved: Record<string, string | undefined> | null = null;

function startSpacePan() {
  if (spacePanSaved) return;
  spacePanSaved = {};
  for (const g of [STACK_GROUP, MPR_GROUP, VOLUME3D_GROUP]) {
    spacePanSaved[g] = primaryTool(g);
    setPrimaryTool(g, "Pan");
  }
}

function endSpacePan() {
  if (!spacePanSaved) return;
  for (const [g, tool] of Object.entries(spacePanSaved)) if (tool) setPrimaryTool(g, tool as ToolName);
  spacePanSaved = null;
}

export function installShortcuts(): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const s = viewer.get();
    const id = s.activeViewportId;
    const key = e.key;
    const lower = key.toLowerCase();
    let handled = true;
    if (key === " ") {
      if (!e.repeat) startSpacePan();
    } else if (key === "ArrowUp" || key === "ArrowLeft") scrollBy(id, -1);
    else if (key === "ArrowDown" || key === "ArrowRight") scrollBy(id, 1);
    else if (key === "PageUp") scrollBy(id, -10);
    else if (key === "PageDown") scrollBy(id, 10);
    else if (key === "Home") jumpToIndex(id, 0);
    else if (key === "End") {
      const v = getViewport(id);
      if (v) jumpToIndex(id, sliceIndex(v).count - 1);
    } else if (TOOL_KEYS[lower]) setActiveTool(TOOL_KEYS[lower]!);
    else if (lower === "r") resetAll(id);
    else if (lower === "i") toggleInvert(id);
    else if (lower === "f") fitToWindow(id);
    else if (lower === "c") toggleCine(id);
    else if (lower === "m") toggleMaximize(id);
    else if (key === "[") viewer.set({ leftOpen: !s.leftOpen });
    else if (key === "]") viewer.set({ rightOpen: !s.rightOpen });
    else if (key === "1") setLayout("1x1");
    else if (key === "2") setLayout("1x2");
    else if (key === "4") setLayout("2x2");
    else if (key === "?") viewer.set({ showHelp: !s.showHelp });
    else if (key === "Delete" || key === "Backspace") {
      const selected = annotation.selection.getAnnotationsSelected() as string[];
      if (selected.length) selected.forEach((uid) => removeMeasurement(uid));
      else handled = false;
    } else if (key === "Escape") {
      const v = getViewport(id);
      if (v) cancelActiveManipulations(v.element);
      annotation.selection.deselectAnnotation();
      if (s.showHelp) viewer.set({ showHelp: false });
      else if (s.maximized) viewer.set({ maximized: null });
    } else handled = false;
    if (handled) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === " ") endSpacePan();
  };
  const onBlur = () => endSpacePan();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  };
}
