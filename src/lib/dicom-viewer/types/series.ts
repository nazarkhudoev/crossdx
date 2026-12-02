/** An image in display order: one frame of one file. */
export interface SeriesImage {
  imageId: string;
  fileIndex: number;
  /** 1-based frame within a multi-frame file; null for single-frame files. */
  frame: number | null;
  instanceNumber: number | null;
  sopInstanceUid: string;
}

export type OrientationLabel = "Axial" | "Coronal" | "Sagittal" | "Oblique" | null;

/**
 * A displayable set of images: one series, or one multi-frame object of a series
 * (each ultrasound clip, for example, is shown on its own).
 */
export interface Series {
  key: string;
  studyKey: string;
  seriesInstanceUid: string;
  seriesNumber: number | null;
  seriesDescription: string | null;
  modality: string | null;
  frameOfReferenceUid: string | null;
  images: SeriesImage[];
  imageIds: string[];
  /** e.g. "clip 2 of 3" when a series is split per multi-frame object. */
  part: string | null;
  orientation: OrientationLabel;
  isMultiFrame: boolean;
  /** Frames per second from FrameTime / CineRate, for cine playback. */
  frameRate: number | null;
  /** Whether the images form a regular volume that can be reconstructed (MPR, MIP, 3D). */
  reconstructable: boolean;
  /** Why it isn't, shown in the interface. */
  reconstructableReason: string | null;
  sliceSpacing: number | null;
  rows: number;
  columns: number;
  isColor: boolean;
  /** Set when the images are known not to be decodable (see DicomHeaderSummary.unsupported). */
  unsupported: string | null;
  /** More images of this series may still be arriving (remote sources): counts and positions aren't final. */
  loading?: boolean;
  /** Files of this series that couldn't be downloaded or read. */
  missing?: number;
}
