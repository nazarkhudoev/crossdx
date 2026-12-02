import { describe, expect, it } from "vitest";
import { createRemoteQueue } from "@/lib/dicom-viewer/dicom/remote-queue";

const files = (spec: Record<string, number>) =>
  Object.entries(spec).flatMap(([seriesUid, n]) => Array.from({ length: n }, (_, i) => ({ url: `/${seriesUid}/${i}`, name: `${seriesUid}-${i}.dcm`, seriesUid })));

function drain(q: ReturnType<typeof createRemoteQueue>, onScreen: string[] = []) {
  const out: number[] = [];
  for (let i = q.next(onScreen); i !== null; i = q.next(onScreen)) out.push(i);
  return out;
}

describe("DICOM viewer: remote download order", () => {
  it("starts with the series asked for, then one file of each other series", () => {
    const list = files({ a: 10, b: 10, c: 10 });
    const order = drain(createRemoteQueue(list, "b")).map((i) => list[i]!.seriesUid);
    expect(order.slice(0, 8)).toEqual(["b", "b", "b", "b", "b", "b", "a", "c"]);
    expect(order.slice(8, 12)).toEqual(["b", "b", "b", "b"]);
  });

  it("prefers the series on screen, and hands out every file once", () => {
    const list = files({ a: 10, b: 10, c: 10 });
    const order = drain(createRemoteQueue(list, "a"), ["c"]);
    expect(order.slice(8, 17).map((i) => list[i]!.seriesUid)).toEqual(Array(9).fill("c"));
    expect([...order].sort((x, y) => x - y)).toEqual(list.map((_, i) => i));
  });

  it("copes with no files and with an unknown series", () => {
    expect(createRemoteQueue([]).next()).toBeNull();
    expect(drain(createRemoteQueue(files({ a: 2 }), "nope"))).toEqual([0, 1]);
  });

  it("is loading until the last file of the series is settled, and counts missing ones", () => {
    const q = createRemoteQueue(files({ a: 2, b: 1 }));
    q.settle(0, { seriesUid: "a" });
    expect(q.isLoading("a")).toBe(true);
    q.settle(1, { failed: true });
    expect(q.isLoading("a")).toBe(false);
    expect(q.missing("a")).toBe(1);
    expect(q.isLoading("b")).toBe(true);
  });

  it("treats every series as loading while files of uncertain series remain", () => {
    const unnamed = createRemoteQueue([
      { url: "/1", name: "1" },
      { url: "/2", name: "2" },
    ]);
    unnamed.settle(0, { seriesUid: "x" });
    expect(unnamed.isLoading("x")).toBe(true);
    unnamed.settle(1, { seriesUid: "x" });
    expect(unnamed.isLoading("x")).toBe(false);

    const wrong = createRemoteQueue(files({ a: 2 }));
    wrong.settle(0, { seriesUid: "real" });
    expect(wrong.isLoading("real")).toBe(true);
    wrong.settle(1, { seriesUid: "real" });
    expect(wrong.isLoading("real")).toBe(false);
  });
});
