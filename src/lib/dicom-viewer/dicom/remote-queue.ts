import type { RemoteFile } from "../types/source";

/*
 * The download order for a remote source, and which series are still arriving.
 * The series asked for comes first; then one file of every other series, so
 * the whole case can be browsed; then whatever is on screen; then the rest.
 */

const HEAD_START = 6;

export function createRemoteQueue(files: RemoteFile[], initialSeriesUid?: string | null) {
  const groups = new Map<string, number[]>();
  files.forEach((f, i) => {
    const uid = f.seriesUid ?? "";
    const list = groups.get(uid);
    if (list) list.push(i);
    else groups.set(uid, [i]);
  });
  const first = initialSeriesUid && groups.has(initialSeriesUid) ? initialSeriesUid : (groups.keys().next().value ?? "");
  const order = [first, ...[...groups.keys()].filter((uid) => uid !== first)];
  const remaining = new Map([...groups].map(([uid, list]) => [uid, list.length]));
  const missing = new Map<string, number>();
  // Files with no series named, or whose header names another one: any series could still grow from them.
  const uncertain = new Set<string>([""]);
  const seeds = order.slice(1);
  let headStart = HEAD_START;

  return {
    /** The next file to download; `onScreen` lists the series being looked at, most important first. */
    next(onScreen: string[] = []): number | null {
      const firstList = groups.get(first);
      if (headStart > 0 && firstList?.length) {
        headStart--;
        return firstList.shift()!;
      }
      while (seeds.length) {
        const list = groups.get(seeds.shift()!)!;
        if (list.length) return list.shift()!;
      }
      for (const uid of [...onScreen, ...order]) {
        const list = groups.get(uid);
        if (list?.length) return list.shift()!;
      }
      return null;
    },
    /** A file was read (with the series its header names), or couldn't be. */
    settle(index: number, outcome: { seriesUid: string } | { failed: true }) {
      const declared = files[index]!.seriesUid ?? "";
      remaining.set(declared, (remaining.get(declared) ?? 1) - 1);
      if ("failed" in outcome) missing.set(declared, (missing.get(declared) ?? 0) + 1);
      else if (outcome.seriesUid !== declared) uncertain.add(declared);
    },
    /** Whether more images of this series may still arrive. */
    isLoading(seriesUid: string) {
      if ((remaining.get(seriesUid) ?? 0) > 0) return true;
      return [...uncertain].some((uid) => (remaining.get(uid) ?? 0) > 0);
    },
    /** How many of the series' files couldn't be opened. */
    missing: (seriesUid: string) => missing.get(seriesUid) ?? 0,
  };
}
