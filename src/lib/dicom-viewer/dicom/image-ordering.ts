import type { DicomHeaderSummary } from "../types/dicom";
import type { OrientationLabel } from "../types/series";

/*
 * Slice order comes from geometry, not file names: each image's position is
 * projected onto the slice normal (row direction × column direction).
 */

type Vec3 = [number, number, number];

export const cross = (a: number[], b: number[]): Vec3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

export function sliceNormal(orientation: number[]): Vec3 {
  return cross(orientation.slice(0, 3), orientation.slice(3, 6));
}

/** The plane an orientation is closest to. */
export function orientationLabel(orientation: number[] | null): OrientationLabel {
  if (!orientation || orientation.length < 6) return null;
  const n = sliceNormal(orientation).map(Math.abs);
  const max = Math.max(...n);
  if (max < 0.8) return "Oblique";
  if (n[2] === max) return "Axial";
  if (n[1] === max) return "Coronal";
  return "Sagittal";
}

export function sameOrientation(a: number[] | null, b: number[] | null, tolerance = 1e-3) {
  if (!a || !b) return a === b;
  return a.every((v, i) => Math.abs(v - b[i]!) < tolerance);
}

export interface Orderable {
  summary: Pick<DicomHeaderSummary, "imagePositionPatient" | "imageOrientationPatient" | "instanceNumber" | "acquisitionNumber" | "sopInstanceUid">;
  path: string;
}

const naturalCompare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

/**
 * Sorts single-frame images. With full geometry, by position along the normal,
 * keeping the direction the instance numbers run in (so a head-to-feet series
 * stays head-to-feet). Otherwise by instance number, then path.
 */
export function orderImages<T extends Orderable>(items: T[]): { ordered: T[]; byGeometry: boolean; positions: number[] | null } {
  const orientation = items[0]?.summary.imageOrientationPatient;
  const geometric =
    items.length > 1 &&
    orientation !== null &&
    orientation !== undefined &&
    items.every((i) => i.summary.imagePositionPatient && sameOrientation(i.summary.imageOrientationPatient, orientation));
  if (geometric) {
    const normal = sliceNormal(orientation);
    const keyed = items.map((item) => ({ item, d: dot(item.summary.imagePositionPatient!, normal) }));
    keyed.sort((a, b) => a.d - b.d || (a.item.summary.instanceNumber ?? 0) - (b.item.summary.instanceNumber ?? 0));
    // Keep the direction the instance numbers run in, when they agree overall.
    const numbered = keyed.filter((k) => k.item.summary.instanceNumber !== null);
    if (numbered.length > 1) {
      let rising = 0;
      for (let i = 1; i < numbered.length; i++) rising += Math.sign(numbered[i]!.item.summary.instanceNumber! - numbered[i - 1]!.item.summary.instanceNumber!);
      if (rising < 0) keyed.reverse();
    }
    return { ordered: keyed.map((k) => k.item), byGeometry: true, positions: keyed.map((k) => k.d) };
  }
  const ordered = [...items].sort(
    (a, b) =>
      (a.summary.acquisitionNumber ?? 0) - (b.summary.acquisitionNumber ?? 0) ||
      (a.summary.instanceNumber ?? Number.MAX_SAFE_INTEGER) - (b.summary.instanceNumber ?? Number.MAX_SAFE_INTEGER) ||
      naturalCompare(a.path, b.path) ||
      a.summary.sopInstanceUid.localeCompare(b.summary.sopInstanceUid),
  );
  return { ordered, byGeometry: false, positions: null };
}

/**
 * Whether positions along the normal are evenly spaced (a reconstructable
 * volume). Returns the spacing in mm, or a reason why not.
 */
export function regularSpacing(positions: number[]): { spacing: number } | { reason: string } {
  if (positions.length < 3) return { reason: "Fewer than 3 slices" };
  const gaps: number[] = [];
  for (let i = 1; i < positions.length; i++) gaps.push(Math.abs(positions[i]! - positions[i - 1]!));
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (mean < 1e-3) return { reason: "Slices are at the same position" };
  const worst = Math.max(...gaps.map((g) => Math.abs(g - mean)));
  if (worst > mean * 0.1 + 0.01) return { reason: "Slices are not evenly spaced" };
  return { spacing: mean };
}
