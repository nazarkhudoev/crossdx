import { Enums, StackViewport, VolumeViewport, cache, eventTarget, metaData, utilities, type Types } from "@cornerstonejs/core";
import type { ViewportInfo } from "../types/viewport";
import { viewportInfo } from "../state/viewer-state";
import { getEngine } from "./rendering-engine";
import { edgeLabels } from "./orientation";

/*
 * Operations on the viewer's viewports, all through Cornerstone's own viewport
 * API (camera, properties, view presentation). The live details shown in the
 * overlays are read from the viewport after each Cornerstone event.
 */

export type AnyViewport = Types.IStackViewport | Types.IVolumeViewport;

export function getViewport(viewportId: string): AnyViewport | undefined {
  try {
    return getEngine().getViewport(viewportId) as AnyViewport | undefined;
  } catch {
    return undefined;
  }
}

export const isStack = (v: unknown): v is Types.IStackViewport => v instanceof StackViewport;
export const isVolume = (v: unknown): v is Types.IVolumeViewport => v instanceof VolumeViewport;

/** CT window presets: width / centre in Hounsfield units. */
export const WINDOW_PRESETS = [
  { id: "brain", label: "Brain", width: 80, center: 40 },
  { id: "lung", label: "Lung", width: 1500, center: -600 },
  { id: "bone", label: "Bone", width: 2500, center: 480 },
  { id: "abdomen", label: "Abdomen", width: 400, center: 50 },
  { id: "mediastinum", label: "Mediastinum", width: 350, center: 50 },
  { id: "soft", label: "Soft tissue", width: 400, center: 40 },
] as const;

export function voiOf(viewport: AnyViewport): { width: number; center: number } | null {
  const range = (viewport.getProperties() as { voiRange?: { lower: number; upper: number } } | undefined)?.voiRange;
  if (!range) return null;
  const { windowWidth, windowCenter } = utilities.windowLevel.toWindowLevel(range.lower, range.upper);
  return { width: windowWidth, center: windowCenter };
}

export function setWindow(viewportId: string, width: number, center: number) {
  const v = getViewport(viewportId);
  if (!v || !(width > 0)) return;
  const voiRange = utilities.windowLevel.toLowHighRange(width, center);
  v.setProperties({ voiRange });
  v.render();
  refreshInfo(viewportId);
}

export function toggleInvert(viewportId: string) {
  const v = getViewport(viewportId);
  if (!v) return;
  const invert = !(v.getProperties() as { invert?: boolean } | undefined)?.invert;
  v.setProperties({ invert });
  v.render();
  refreshInfo(viewportId);
}

function presentation(v: AnyViewport) {
  return v.getViewPresentation() as { rotation?: number; flipHorizontal?: boolean; flipVertical?: boolean };
}

export function rotateBy(viewportId: string, degrees: number) {
  const v = getViewport(viewportId);
  if (!v) return;
  const rotation = (((presentation(v).rotation ?? 0) + degrees) % 360 + 360) % 360;
  v.setViewPresentation({ rotation });
  v.render();
  refreshInfo(viewportId);
}

export function flip(viewportId: string, axis: "horizontal" | "vertical") {
  const v = getViewport(viewportId);
  if (!v) return;
  const p = presentation(v);
  v.setViewPresentation(axis === "horizontal" ? { flipHorizontal: !p.flipHorizontal } : { flipVertical: !p.flipVertical });
  v.render();
  refreshInfo(viewportId);
}

/** Fit: the whole image in view, keeping rotation, flips and window. */
export function fitToWindow(viewportId: string) {
  const v = getViewport(viewportId);
  if (!v) return;
  const p = presentation(v);
  v.resetCamera();
  if (p.rotation || p.flipHorizontal || p.flipVertical) v.setViewPresentation({ rotation: p.rotation ?? 0, flipHorizontal: !!p.flipHorizontal, flipVertical: !!p.flipVertical });
  v.render();
  refreshInfo(viewportId);
}

/** Actual size: one image pixel to one screen pixel. */
export function actualSize(viewportId: string) {
  const v = getViewport(viewportId);
  if (!v) return;
  const data = v.getImageData?.() as { spacing?: number[] } | undefined;
  const rowSpacing = data?.spacing?.[1] ?? 1;
  const height = v.canvas.clientHeight || v.canvas.height;
  v.setCamera({ parallelScale: (height / 2) * rowSpacing });
  v.render();
  refreshInfo(viewportId);
}

/** Reset camera: zoom, pan, rotation and flips back to the default. */
export function resetCamera(viewportId: string) {
  const v = getViewport(viewportId);
  if (!v) return;
  v.setViewPresentation({ rotation: 0, flipHorizontal: false, flipVertical: false });
  v.resetCamera();
  v.render();
  refreshInfo(viewportId);
}

/** Reset image: camera plus window and invert from the image's own values. */
export function resetAll(viewportId: string) {
  const v = getViewport(viewportId);
  if (!v) return;
  resetCamera(viewportId);
  v.resetProperties();
  v.render();
  refreshInfo(viewportId);
}

export function zoomBy(viewportId: string, factor: number) {
  const v = getViewport(viewportId);
  if (!v) return;
  v.setZoom(v.getZoom() * factor);
  v.render();
  refreshInfo(viewportId);
}

export function jumpToIndex(viewportId: string, index: number) {
  const v = getViewport(viewportId);
  if (!v) return;
  const { count } = sliceIndex(v);
  if (!count) return;
  void utilities.jumpToSlice(v.element, { imageIndex: Math.max(0, Math.min(count - 1, index)) });
}

export function scrollBy(viewportId: string, delta: number) {
  const v = getViewport(viewportId);
  if (!v) return;
  utilities.scroll(v as Parameters<typeof utilities.scroll>[0], { delta });
}

/**
 * Replaces a stack with a longer one of the same series, staying on the same
 * image with the same zoom, pan, rotation, flips, window and inversion
 * (Cornerstone's setStack resets all of them).
 */
export async function growStack(viewportId: string, imageIds: string[]) {
  const v = getViewport(viewportId);
  if (!v || !isStack(v)) return;
  const current = v.getImageIds();
  if (current.length === imageIds.length && current.every((id, i) => id === imageIds[i])) return;
  // setStack paints the viewport black and shows the image with default
  // settings before they are restored: keep what the reader sees on screen
  // until the image is back exactly as it was.
  const thaw = freezeFrame(v);
  frozen.add(viewportId);
  try {
    await replaceStack(v, viewportId, imageIds);
  } finally {
    frozen.delete(viewportId);
    refreshInfo(viewportId);
    await thaw();
  }
}

/** A copy of the viewport's picture laid over it; the returned function removes it once Cornerstone has drawn again. */
function freezeFrame(v: Types.IStackViewport): () => Promise<void> {
  const { canvas } = v;
  if (!canvas.width || !canvas.height || !canvas.parentElement) return async () => {};
  const still = document.createElement("canvas");
  still.width = canvas.width;
  still.height = canvas.height;
  still.getContext("2d")?.drawImage(canvas, 0, 0);
  still.setAttribute("aria-hidden", "true");
  still.dataset.frozenFrame = "";
  Object.assign(still.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
  canvas.after(still);
  return () =>
    new Promise<void>((resolve) => {
      const done = () => {
        v.element.removeEventListener(Enums.Events.IMAGE_RENDERED, done);
        clearTimeout(timer);
        // One more frame, so the new picture is on screen before the copy goes.
        requestAnimationFrame(() => {
          still.remove();
          resolve();
        });
      };
      const timer = setTimeout(done, 1000);
      v.element.addEventListener(Enums.Events.IMAGE_RENDERED, done);
    });
}

/** Viewports whose overlay details mustn't change while their stack is replaced. */
const frozen = new Set<string>();

async function replaceStack(v: Types.IStackViewport, viewportId: string, imageIds: string[]) {
  const index = imageIds.indexOf(v.getCurrentImageId());
  if (index < 0) {
    await v.setStack(imageIds, 0);
    v.resetCamera();
  } else {
    const view = v.getViewPresentation();
    const { viewUp, viewPlaneNormal, position, focalPoint, parallelScale } = v.getCamera();
    const { voiRange, isComputedVOI, invert, interpolationType } = v.getProperties();
    await v.setStack(imageIds, index);
    if (getViewport(viewportId) !== v) return;
    v.resetCamera();
    v.setProperties({ invert, interpolationType, ...(voiRange && !isComputedVOI ? { voiRange } : {}) });
    v.setViewPresentation(view);
    // The presentation's zoom is relative to the fitted size, which can differ
    // after the reset; the camera itself puts the image exactly where it was.
    v.setCamera({ viewUp, viewPlaneNormal, position, focalPoint, parallelScale });
  }
  v.render();
}

export function sliceIndex(v: AnyViewport): { index: number; count: number } {
  if (isStack(v)) return { index: v.getCurrentImageIdIndex(), count: v.getImageIds().length };
  if (isVolume(v)) return { index: v.getSliceIndex(), count: v.getNumberOfSlices() };
  return { index: 0, count: 0 };
}

export function readInfo(viewportId: string): ViewportInfo | null {
  const v = getViewport(viewportId);
  if (!v) return null;
  const { index, count } = sliceIndex(v);
  const voi = voiOf(v);
  const p = presentation(v);
  const camera = v.getCamera();
  const imageId = isStack(v) ? v.getCurrentImageId() : (v.getCurrentImageId?.() ?? null);
  const plane = imageId ? (metaData.get("imagePlaneModule", imageId) as { sliceLocation?: number } | undefined) : undefined;
  return {
    viewportId,
    imageIndex: index,
    imageCount: count,
    windowWidth: voi ? Math.round(voi.width) : null,
    windowCenter: voi ? Math.round(voi.center) : null,
    zoom: v.getZoom(),
    rotation: Math.round(p.rotation ?? 0),
    flipHorizontal: !!p.flipHorizontal,
    flipVertical: !!p.flipVertical,
    // MONOCHROME1 images are shown inverted by default; "inverted" means changed from the default.
    invert: !!(v.getProperties() as { invert?: boolean } | undefined)?.invert !== isMonochrome1(imageId),
    imageId: imageId ?? null,
    orientation: camera.viewUp && camera.viewPlaneNormal ? edgeLabels(camera.viewUp, camera.viewPlaneNormal) : null,
    sliceLocation: typeof plane?.sliceLocation === "number" ? plane.sliceLocation : null,
  };
}

function isMonochrome1(imageId: string | null | undefined) {
  if (!imageId) return false;
  const pixel = metaData.get("imagePixelModule", imageId) as { photometricInterpretation?: string } | undefined;
  return pixel?.photometricInterpretation === "MONOCHROME1";
}

let raf: number | null = null;
const dirty = new Set<string>();
/** Coalesces overlay updates to one per animation frame. */
export function refreshInfo(viewportId: string) {
  if (frozen.has(viewportId)) return;
  dirty.add(viewportId);
  if (raf !== null) return;
  raf = requestAnimationFrame(() => {
    raf = null;
    for (const id of dirty) {
      const info = readInfo(id);
      if (info) viewportInfo.set(id, info);
    }
    dirty.clear();
  });
}

const WATCHED = [Enums.Events.STACK_NEW_IMAGE, Enums.Events.VOI_MODIFIED, Enums.Events.CAMERA_MODIFIED, Enums.Events.IMAGE_RENDERED, Enums.Events.VOLUME_NEW_IMAGE];

/** Keeps a viewport's overlay details current. Returns a function that stops watching. */
export function watchViewport(element: HTMLDivElement, viewportId: string) {
  const handler = () => refreshInfo(viewportId);
  for (const e of WATCHED) element.addEventListener(e, handler);
  return () => {
    for (const e of WATCHED) element.removeEventListener(e, handler);
    viewportInfo.remove(viewportId);
  };
}

export { cache, eventTarget };
