/** One measurement or annotation, flattened for the list and for export. */
export interface MeasurementRow {
  annotationUID: string;
  toolName: string;
  label: string;
  /** e.g. "42.3 mm", "Area 120.4 mm² · Mean 35.2 HU". */
  summary: string;
  values: Record<string, number | string>;
  imageId: string | null;
  seriesKey: string | null;
  sliceIndex: number | null;
  visible: boolean;
  locked: boolean;
}
