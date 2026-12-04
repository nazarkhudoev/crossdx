import { Enums, cache, eventTarget, setVolumesForViewports, volumeLoader, type Types } from "@cornerstonejs/core";
import type { Series } from "../types/series";
import { MPR_VIEWPORT_IDS, viewer, type BlendMode } from "../state/viewer-state";
import { getEngine } from "./rendering-engine";
import { getViewport } from "./viewport-manager";

/*
 * Real volume reconstruction: a series' slices are loaded into one 3D image
 * by Cornerstone's streaming volume loader, then resliced on the GPU for the
 * axial, coronal and sagittal views (with optional maximum, minimum or average
 * intensity projection over a slab) and ray-cast for 3D rendering.
 */

const VOLUME_SCHEME = "cornerstoneStreamingImageVolume";

export const volumeIdFor = (series: Series) => `${VOLUME_SCHEME}:dv-${hash(series.key)}`;

function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export const VOLUME_PRESETS_CT = ["CT-Bone", "CT-Soft-Tissue", "CT-Lung", "CT-Chest-Vessels", "CT-Cardiac", "CT-MIP", "CT-Muscle", "CT-Fat", "CT-AAA"] as const;
export const VOLUME_PRESETS_MR = ["MR-Default", "MR-Angio", "MR-MIP", "MR-T2-Brain"] as const;

let progressListener: ((e: Event) => void) | null = null;

/** Creates (or reuses) the volume for a series and starts streaming its slices. */
const creating = new Map<string, Promise<string>>();

export function ensureVolume(series: Series): Promise<string> {
  const volumeId = volumeIdFor(series);
  if (cache.getVolume(volumeId)) return Promise.resolve(volumeId);
  let p = creating.get(volumeId);
  if (!p) {
    p = createVolume(series, volumeId).finally(() => creating.delete(volumeId));
    creating.set(volumeId, p);
  }
  return p;
}

async function createVolume(series: Series, volumeId: string): Promise<string> {
  const volume = await volumeLoader.createAndCacheVolume(volumeId, { imageIds: series.imageIds });
  const total = series.imageIds.length;
  let loaded = 0;
  viewer.set({ volumeLoading: { loaded, total } });
  if (progressListener) eventTarget.removeEventListener(Enums.Events.IMAGE_VOLUME_LOADING_COMPLETED, progressListener);
  const onImage = (e: Event) => {
    const d = (e as CustomEvent<{ volumeId?: string }>).detail;
    if (d?.volumeId !== volumeId) return;
    loaded = Math.min(total, loaded + 1);
    viewer.set({ volumeLoading: loaded >= total ? null : { loaded, total } });
  };
  const onDone = (e: Event) => {
    const d = (e as CustomEvent<{ volumeId?: string }>).detail;
    if (d?.volumeId !== volumeId) return;
    viewer.set({ volumeLoading: null });
    eventTarget.removeEventListener(Enums.Events.IMAGE_VOLUME_MODIFIED, onImage);
    eventTarget.removeEventListener(Enums.Events.IMAGE_VOLUME_LOADING_COMPLETED, onDone);
  };
  progressListener = onDone;
  eventTarget.addEventListener(Enums.Events.IMAGE_VOLUME_MODIFIED, onImage);
  eventTarget.addEventListener(Enums.Events.IMAGE_VOLUME_LOADING_COMPLETED, onDone);
  (volume as unknown as { load: () => void }).load();
  return volumeId;
}

export async function showMpr(series: Series, viewportIds: string[]) {
  const volumeId = await ensureVolume(series);
  await setVolumesForViewports(getEngine(), [{ volumeId }], viewportIds);
  for (const id of viewportIds) getViewport(id)?.render();
  return volumeId;
}

export async function show3d(series: Series, viewportId: string, preset: string) {
  const volumeId = await ensureVolume(series);
  await setVolumesForViewports(getEngine(), [{ volumeId }], [viewportId]);
  const v = getViewport(viewportId) as Types.IVolumeViewport | undefined;
  if (!v) return;
  v.setProperties({ preset });
  // Open from the front. Cornerstone's default camera looks along the slice
  // direction, which for an axial series is straight down from the head: the
  // rendering then looks like a flat 2D slice.
  orient3d(viewportId, "anterior");
}

export function set3dPreset(viewportId: string, preset: string) {
  const v = getViewport(viewportId) as Types.IVolumeViewport | undefined;
  if (!v) return;
  v.setProperties({ preset });
  v.render();
}

const BLEND: Record<BlendMode, Enums.BlendModes> = {
  composite: Enums.BlendModes.COMPOSITE,
  mip: Enums.BlendModes.MAXIMUM_INTENSITY_BLEND,
  minip: Enums.BlendModes.MINIMUM_INTENSITY_BLEND,
  average: Enums.BlendModes.AVERAGE_INTENSITY_BLEND,
};

/** Projection over a slab for the three planes. A thickness of 0 shows single slices. */
export function setProjection(mode: BlendMode, slabThickness: number) {
  for (const id of [MPR_VIEWPORT_IDS.axial, MPR_VIEWPORT_IDS.coronal, MPR_VIEWPORT_IDS.sagittal]) {
    const v = getViewport(id) as Types.IVolumeViewport | undefined;
    if (!v) continue;
    v.setBlendMode(BLEND[mode]);
    if (mode === "composite" || slabThickness <= 0) v.resetSlabThickness();
    else v.setSlabThickness(slabThickness);
    v.render();
  }
}

/** The volume's box in the patient, known as soon as the volume exists; null before that. */
function volumeBounds(v: Types.IVolumeViewport) {
  const bounds = (v.getDefaultActor?.()?.actor as { getBounds?: () => number[] } | undefined)?.getBounds?.();
  if (!bounds || bounds.length < 6 || bounds.some((b) => !Number.isFinite(b)) || bounds[1]! <= bounds[0]!) return null;
  return bounds as [number, number, number, number, number, number];
}

/** The parallel scale at which the whole volume fits a 3D view of this shape, seen from a direction. */
export function fit3dScale(v: Types.IVolumeViewport, aspect: number, normal: Types.Point3, up: Types.Point3): number | null {
  const bounds = volumeBounds(v);
  if (!bounds || !(aspect > 0)) return null;
  const [x0, x1, y0, y1, z0, z1] = bounds;
  const right: Types.Point3 = [up[1] * normal[2] - up[2] * normal[1], up[2] * normal[0] - up[0] * normal[2], up[0] * normal[1] - up[1] * normal[0]];
  const extent = (axis: Types.Point3) => Math.abs(axis[0]) * (x1 - x0) + Math.abs(axis[1]) * (y1 - y0) + Math.abs(axis[2]) * (z1 - z0);
  return 1.05 * Math.max(extent(up) / 2, extent(right) / 2 / aspect);
}

/** The shape each 3D view was last fitted for. */
const aspects = new WeakMap<object, number>();

const aspectOf = (v: { canvas: HTMLCanvasElement }) => (v.canvas.clientWidth > 0 && v.canvas.clientHeight > 0 ? v.canvas.clientWidth / v.canvas.clientHeight : 0);

/** After a 3D view changed shape: as much of the volume in view as before, relative to fitting it. */
export function refit3d(v: Types.IVolumeViewport) {
  const now = aspectOf(v);
  const before = aspects.get(v);
  if (!now) return;
  aspects.set(v, now);
  const { parallelScale, viewPlaneNormal, viewUp } = v.getCamera();
  if (!before || !parallelScale || !viewPlaneNormal || !viewUp || Math.abs(now - before) < 0.001) return;
  const was = fit3dScale(v, before, viewPlaneNormal, viewUp);
  const fits = fit3dScale(v, now, viewPlaneNormal, viewUp);
  if (was && fits) v.setCamera({ parallelScale: (parallelScale / was) * fits });
}

/** 3D camera to a standard direction. */
export function orient3d(viewportId: string, view: "anterior" | "posterior" | "left" | "right" | "superior" | "inferior") {
  const v = getViewport(viewportId) as Types.IVolumeViewport | undefined;
  if (!v) return;
  const dirs: Record<typeof view, { normal: Types.Point3; up: Types.Point3 }> = {
    anterior: { normal: [0, -1, 0], up: [0, 0, 1] },
    posterior: { normal: [0, 1, 0], up: [0, 0, 1] },
    left: { normal: [1, 0, 0], up: [0, 0, 1] },
    right: { normal: [-1, 0, 0], up: [0, 0, 1] },
    superior: { normal: [0, 0, 1], up: [0, -1, 0] },
    inferior: { normal: [0, 0, -1], up: [0, 1, 0] },
  };
  const { normal, up } = dirs[view];
  // Everything comes from the volume's own geometry, which is known as soon as
  // the volume exists. Cornerstone's resetCamera() measures what is currently
  // drawn instead; on a volume whose slices are still streaming in that is
  // nothing, and the camera it computes shows a black view.
  const bounds = volumeBounds(v);
  if (!bounds) return;
  const [x0, x1, y0, y1, z0, z1] = bounds;
  const center: Types.Point3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.max(1, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);
  const distance = 4 * radius;
  const aspect = aspectOf(v) || 1;
  aspects.set(v, aspect);
  const parallelScale = fit3dScale(v, aspect, normal, up)!;
  v.setCamera({
    viewPlaneNormal: normal,
    viewUp: up,
    focalPoint: center,
    position: [center[0] + normal[0] * distance, center[1] + normal[1] * distance, center[2] + normal[2] * distance],
    parallelScale,
    clippingRange: [distance - 1.5 * radius, distance + 1.5 * radius],
  });
  v.render();
}

export function releaseVolume(series: Series | null) {
  if (!series) return;
  const id = volumeIdFor(series);
  if (cache.getVolume(id)) cache.removeVolumeLoadObject(id);
}
