import { describe, expect, it } from "vitest";
import { clampPanel, DEFAULT_PANES, equal, moveDivider, parsePanes, splitFor } from "@/lib/dicom-viewer/state/panes";

const total = (f: number[]) => f.reduce((a, b) => a + b, 0);

describe("DICOM viewer: area sizes", () => {
  it("moves a divider between its two neighbours only", () => {
    const next = moveDivider(equal(3), 0, 0.1, 0.05);
    expect(next[0]).toBeCloseTo(1 / 3 + 0.1);
    expect(next[1]).toBeCloseTo(1 / 3 - 0.1);
    expect(next[2]).toBeCloseTo(1 / 3);
    expect(total(next)).toBeCloseTo(1);
  });

  it("never makes a viewport smaller than the minimum, even in a tiny window", () => {
    expect(moveDivider([0.5, 0.5], 0, -5, 0.2)).toEqual([0.2, 0.8]);
    expect(moveDivider([0.5, 0.5], 0, 5, 0.2)[1]).toBeCloseTo(0.2);
    expect(moveDivider([0.5, 0.5], 0, 0.3, 0.9)).toEqual([0.5, 0.5]);
    expect(moveDivider([0.5, 0.5], 0, NaN, 0.1)).toEqual([0.5, 0.5]);
    expect(moveDivider([1], 0, 0.1, 0.1)).toEqual([1]);
  });

  it("keeps panels usable and leaves room for the images", () => {
    expect(clampPanel(50, 1600, 320)).toBe(180);
    expect(clampPanel(400, 1600, 320)).toBe(400);
    expect(clampPanel(2000, 1600, 320)).toBe(640);
    expect(clampPanel(600, 1024, 288)).toBe(1024 - 288 - 320);
    expect(clampPanel(600, 500, 288)).toBe(180);
  });

  it("gives each layout its own split, equal by default", () => {
    expect(splitFor({}, "standard", "2x2")).toEqual({ columns: [0.5, 0.5], rows: [0.5, 0.5] });
    expect(splitFor({}, "mpr", "1x1").columns).toHaveLength(3);
    const splits = { "2x2": { columns: [0.7, 0.3], rows: [0.5, 0.5] } };
    expect(splitFor(splits, "standard", "2x2").columns).toEqual([0.7, 0.3]);
    expect(splitFor(splits, "3d", "2x2").columns).toEqual([0.5, 0.5]);
  });

  it("restores what was saved and ignores what can't be used", () => {
    const saved = { leftOpen: false, rightOpen: true, leftWidth: 240, rightWidth: 400, splits: { "1x2": { columns: [0.6, 0.4], rows: [1] } } };
    expect(parsePanes(JSON.stringify(saved))).toEqual(saved);
    for (const bad of [null, "", "nonsense", "null", "5", "[]"]) expect(parsePanes(bad)).toEqual(DEFAULT_PANES);
    const broken = { leftWidth: -5, rightWidth: "wide", splits: { "1x2": { columns: [0.9, 0.9], rows: [1] }, "2x2": { columns: [1], rows: [1] }, unknown: { columns: [1], rows: [1] }, mpr: null } };
    expect(parsePanes(JSON.stringify(broken))).toEqual(DEFAULT_PANES);
  });
});
