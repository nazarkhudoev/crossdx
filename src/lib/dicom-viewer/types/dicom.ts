/**
 * What the import worker reads from each file's header: enough to group, order
 * and label images without loading pixel data. Full metadata for rendering comes
 * from the same header bytes through the Cornerstone metadata provider.
 */
export interface DicomHeaderSummary {
  sopInstanceUid: string;
  sopClassUid: string | null;
  transferSyntaxUid: string | null;
  patientName: string | null;
  patientId: string | null;
  patientBirthDate: string | null;
  patientSex: string | null;
  studyInstanceUid: string;
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  accessionNumber: string | null;
  seriesInstanceUid: string;
  seriesNumber: number | null;
  seriesDescription: string | null;
  modality: string | null;
  frameOfReferenceUid: string | null;
  instanceNumber: number | null;
  numberOfFrames: number;
  rows: number;
  columns: number;
  samplesPerPixel: number;
  photometricInterpretation: string | null;
  imagePositionPatient: [number, number, number] | null;
  imageOrientationPatient: [number, number, number, number, number, number] | null;
  /** Per-frame positions of enhanced multi-frame images, when present. */
  framePositions: [number, number, number][] | null;
  pixelSpacing: [number, number] | null;
  sliceThickness: number | null;
  sliceLocation: number | null;
  acquisitionNumber: number | null;
  frameTime: number | null;
  /** Why the image can't be decoded, when that is known from the header. */
  unsupported: string | null;
}

export interface ParsedDicomFile {
  /** Index in the dicom-image-loader file manager: the image id is `dicomfile:${fileIndex}`. */
  fileIndex: number;
  fileName: string;
  /** Relative path inside a dropped or chosen folder, when known. */
  path: string;
  sizeBytes: number;
  summary: DicomHeaderSummary;
}

export type ImportFailureReason = "not-dicom" | "corrupt" | "no-pixel-data" | "unsupported" | "download";

export interface ImportFailure {
  fileName: string;
  path: string;
  reason: ImportFailureReason;
  message: string;
}

export interface ImportProgress {
  total: number;
  processed: number;
  imported: number;
  failed: number;
  /** Bytes read so far, for large folders. */
  bytes: number;
  done: boolean;
  startedAt: number;
}
