import type { DataSet } from "dicom-parser";
import type { DicomHeaderSummary } from "../types/dicom";

/*
 * Reads the fields used for grouping, ordering and labelling from a parsed
 * header. Shared by the import worker and the tests.
 */

const str = (ds: DataSet | undefined, tag: string): string | null => {
  const value = ds?.string(tag)?.trim();
  return value ? value : null;
};

const int = (ds: DataSet | undefined, tag: string): number | null => {
  const raw = str(ds, tag);
  if (raw === null) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

const decimals = (ds: DataSet | undefined, tag: string): number[] | null => {
  const raw = str(ds, tag);
  if (raw === null) return null;
  const values = raw.split("\\").map((v) => Number.parseFloat(v));
  return values.every(Number.isFinite) ? values : null;
};

const first = (ds: DataSet | undefined, sequence: string): DataSet | undefined => ds?.elements[sequence]?.items?.[0]?.dataSet;

const triple = (v: number[] | null) => (v && v.length >= 3 ? ([v[0], v[1], v[2]] as [number, number, number]) : null);

export function summariseHeader(ds: DataSet): DicomHeaderSummary {
  // Enhanced multi-frame objects keep geometry in functional group sequences.
  const shared = first(ds, "x52009229");
  const perFrame = ds.elements.x52009230?.items ?? [];
  const sharedOrientation = decimals(first(shared, "x00209116"), "x00200037");
  const sharedMeasures = first(shared, "x00289110");
  const firstFrame = perFrame[0]?.dataSet;
  const orientation = decimals(ds, "x00200037") ?? sharedOrientation ?? decimals(first(firstFrame, "x00209116"), "x00200037");
  const spacing = decimals(ds, "x00280030") ?? decimals(sharedMeasures, "x00280030") ?? decimals(first(firstFrame, "x00289110"), "x00280030") ?? decimals(ds, "x00181164");
  const framePositions = perFrame.length
    ? perFrame.map((item) => triple(decimals(first(item.dataSet, "x00209113"), "x00200032"))).filter((p): p is [number, number, number] => p !== null)
    : null;
  const frameTime = Number.parseFloat(str(ds, "x00181063") ?? "");
  const cineRate = Number.parseFloat(str(ds, "x00180040") ?? "");

  return {
    sopInstanceUid: str(ds, "x00080018") ?? "",
    sopClassUid: str(ds, "x00080016") ?? str(ds, "x00020002"),
    transferSyntaxUid: str(ds, "x00020010"),
    patientName: str(ds, "x00100010"),
    patientId: str(ds, "x00100020"),
    patientBirthDate: str(ds, "x00100030"),
    patientSex: str(ds, "x00100040"),
    studyInstanceUid: str(ds, "x0020000d") ?? "unknown-study",
    studyDate: str(ds, "x00080020"),
    studyTime: str(ds, "x00080030"),
    studyDescription: str(ds, "x00081030"),
    accessionNumber: str(ds, "x00080050"),
    seriesInstanceUid: str(ds, "x0020000e") ?? "unknown-series",
    seriesNumber: int(ds, "x00200011"),
    seriesDescription: str(ds, "x0008103e"),
    modality: str(ds, "x00080060"),
    frameOfReferenceUid: str(ds, "x00200052"),
    instanceNumber: int(ds, "x00200013"),
    numberOfFrames: Math.max(1, int(ds, "x00280008") ?? 1),
    rows: ds.uint16("x00280010") ?? 0,
    columns: ds.uint16("x00280011") ?? 0,
    samplesPerPixel: ds.uint16("x00280002") ?? 1,
    photometricInterpretation: str(ds, "x00280004"),
    imagePositionPatient: triple(decimals(ds, "x00200032")) ?? framePositions?.[0] ?? null,
    imageOrientationPatient: orientation && orientation.length >= 6 ? (orientation.slice(0, 6) as DicomHeaderSummary["imageOrientationPatient"]) : null,
    framePositions: framePositions && framePositions.length ? framePositions : null,
    pixelSpacing: spacing && spacing.length >= 2 && spacing[0]! > 0 && spacing[1]! > 0 ? [spacing[0]!, spacing[1]!] : null,
    sliceThickness: decimals(ds, "x00180050")?.[0] ?? decimals(sharedMeasures, "x00180050")?.[0] ?? null,
    sliceLocation: decimals(ds, "x00201041")?.[0] ?? null,
    acquisitionNumber: int(ds, "x00200012"),
    unsupported: ds.elements.x00281221 || ds.elements.x00281222 ? "It uses a segmented colour palette, which the image decoder doesn't support." : null,
    frameTime: Number.isFinite(frameTime) && frameTime > 0 ? frameTime : Number.isFinite(cineRate) && cineRate > 0 ? 1000 / cineRate : null,
  };
}
