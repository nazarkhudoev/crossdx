import { RenderingEngine, getRenderingEngine } from "@cornerstonejs/core";

/** The viewer uses one rendering engine (one WebGL context) for all its viewports. */
export const ENGINE_ID = "crossdx-dicom-viewer";

export function getEngine(): RenderingEngine {
  return (getRenderingEngine(ENGINE_ID) as RenderingEngine | undefined) ?? new RenderingEngine(ENGINE_ID);
}

export function destroyEngine() {
  const engine = getRenderingEngine(ENGINE_ID);
  if (engine && !engine.hasBeenDestroyed) engine.destroy();
}
