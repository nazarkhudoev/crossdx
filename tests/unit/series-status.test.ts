import { describe, expect, it } from "vitest";
import { isStillLoading } from "@/lib/dicom-viewer/state/series-status";
import type { Series } from "@/lib/dicom-viewer/types/series";

const series = (n: number, loading = false) => ({ imageIds: Array.from({ length: n }, (_, i) => `dicomfile:${i}`), loading }) as unknown as Series;

describe("DICOM viewer: whether a viewport shows the whole series", () => {
  it("is still loading while images arrive", () => {
    expect(isStillLoading(series(306, true), "dv-cell-0", { imageCount: 306 })).toBe(true);
  });

  it("is still loading when every image has arrived but the viewport doesn't have them all", () => {
    expect(isStillLoading(series(306), "dv-cell-0", { imageCount: 302 })).toBe(true);
    expect(isStillLoading(series(306), "dv-cell-0", { imageCount: 306 })).toBe(false);
  });

  it("doesn't compare reformatted planes, whose slice count is their own", () => {
    expect(isStillLoading(series(306), "dv-mpr-coronal", { imageCount: 512 })).toBe(false);
    expect(isStillLoading(series(306, true), "dv-mpr-coronal", { imageCount: 512 })).toBe(true);
  });
});
