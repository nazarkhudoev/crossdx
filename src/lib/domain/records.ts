export const RECORD_CATEGORIES = [
  "laboratory",
  "imaging",
  "prescription",
  "report",
  "consultation",
  "other",
] as const;

export type RecordCategory = (typeof RECORD_CATEGORIES)[number];

export function isRecordCategory(value: unknown): value is RecordCategory {
  return typeof value === "string" && (RECORD_CATEGORIES as readonly string[]).includes(value);
}

/** Label on a record ("Imaging Report") and on the filter chip ("Imaging"). */
export const CATEGORY_LABELS: Record<RecordCategory, { record: string; filter: string; upload: string }> = {
  laboratory: { record: "Laboratory", filter: "Laboratory", upload: "Lab result or blood test" },
  imaging: { record: "Imaging Report", filter: "Imaging", upload: "Imaging or radiology report" },
  prescription: { record: "Prescription", filter: "Prescriptions", upload: "Prescription or medication list" },
  report: { record: "Report", filter: "Reports", upload: "Medical report" },
  consultation: { record: "Consultation", filter: "Consultations", upload: "Visit summary or referral letter" },
  other: { record: "Other", filter: "Other", upload: "Other document" },
};

export const RECORD_SORTS = ["newest", "oldest", "title"] as const;
export type RecordSort = (typeof RECORD_SORTS)[number];

export function isRecordSort(value: unknown): value is RecordSort {
  return typeof value === "string" && (RECORD_SORTS as readonly string[]).includes(value);
}

/** "Brain_MRI-report.final.pdf" -> "Brain MRI report final" */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "");
  const title = base.replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  return title || "Untitled record";
}
