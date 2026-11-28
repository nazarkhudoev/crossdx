import { synchronizers, SynchronizerManager } from "@cornerstonejs/tools";
import { ENGINE_ID } from "./rendering-engine";

/*
 * Synchronised scrolling between the stack viewports: Cornerstone matches
 * slices by position in the patient (same frame of reference) or, across
 * different frames of reference, by spatial registration.
 */

const SLICE_SYNC = "dv-slice-sync";

export function setSliceSync(viewportIds: string[], enabled: boolean) {
  let sync = SynchronizerManager.getSynchronizer(SLICE_SYNC);
  if (!enabled) {
    if (sync) SynchronizerManager.destroySynchronizer(SLICE_SYNC);
    return;
  }
  if (!sync) sync = synchronizers.createImageSliceSynchronizer(SLICE_SYNC);
  const want = new Set(viewportIds);
  for (const vp of sync.getSourceViewports()) if (!want.has(vp.viewportId)) sync.remove(vp);
  const have = new Set(sync.getSourceViewports().map((v) => v.viewportId));
  for (const id of viewportIds) if (!have.has(id)) sync.add({ renderingEngineId: ENGINE_ID, viewportId: id });
}
