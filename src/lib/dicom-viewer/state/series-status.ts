import type { Series } from "../types/series";
import type { ViewportInfo } from "../types/viewport";

/**
 * Whether a 2D viewport may still be short of images of its series: more are
 * arriving, or they have arrived but aren't in the viewport yet (it waits while
 * someone draws or plays a clip). Its image numbers aren't final until then.
 * Reformatted views are only built from complete series.
 */
export function isStillLoading(series: Series, viewportId: string, info: Pick<ViewportInfo, "imageCount"> | null | undefined): boolean {
  if (series.loading) return true;
  return viewportId.startsWith("dv-cell-") && !!info && info.imageCount !== series.imageIds.length;
}
