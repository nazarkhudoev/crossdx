import { VolumeViewport3D, type Types } from "@cornerstonejs/core";
import { getEngine } from "./rendering-engine";
import { isStack, isVolume, refreshInfo } from "./viewport-manager";
import { refit3d } from "./volume-manager";

/*
 * Resizes the viewports after a divider, panel or window changed size. An image
 * that fits its viewport keeps fitting, so a narrower viewport never cuts part
 * of it off; an image the reader zoomed keeps its zoom. Pan, slice, rotation
 * and window are always kept.
 */

const RETRIES = 30;
let frame: number | null = null;
let attempts = 0;

const isFitted = (v: Types.IViewport) => {
  try {
    return Math.abs(v.getZoom() - 1) < 0.005;
  } catch {
    return false; // nothing shown yet
  }
};

const frameIsPending = (engine: object) => (engine as { _animationFrameSet?: boolean })._animationFrameSet === true;

/** The picture doesn't have the size of its area yet (Cornerstone resizes it with the next rendering). */
function isStale(v: Types.IViewport) {
  const { clientWidth, clientHeight, width, height } = v.canvas;
  if (!clientWidth || !clientHeight) return false;
  const ratio = window.devicePixelRatio || 1;
  return Math.abs(width - clientWidth * ratio) > 1 || Math.abs(height - clientHeight * ratio) > 1;
}

function run() {
  frame = null;
  const engine = getEngine();
  if (engine.hasBeenDestroyed) return;
  // While a frame of its own is pending, Cornerstone notes the new size but skips
  // updating the camera, and never does so later. Wait for that frame first.
  if (frameIsPending(engine) && attempts++ < RETRIES) {
    frame = requestAnimationFrame(run);
    return;
  }
  const viewports = engine.getViewports();
  const fitted = new Set(viewports.filter((v) => (isStack(v) || isVolume(v)) && isFitted(v)));
  engine.resize(true, true);
  for (const v of viewports) {
    if (isStack(v) || isVolume(v)) {
      // The zoom is relative to the size that fits, which the resize just worked out anew.
      if (fitted.has(v) && !isFitted(v)) v.setZoom(1);
      refreshInfo(v.id);
    } else if ((v as Types.IViewport) instanceof VolumeViewport3D) refit3d(v as unknown as Types.IVolumeViewport);
    v.render();
  }
  // An area may have changed again meanwhile.
  if (viewports.some(isStale) && attempts++ < RETRIES) frame = requestAnimationFrame(run);
}

/** At most one resize per animation frame, however many viewports and events ask for it. */
export function scheduleResize() {
  attempts = 0;
  frame ??= requestAnimationFrame(run);
}
