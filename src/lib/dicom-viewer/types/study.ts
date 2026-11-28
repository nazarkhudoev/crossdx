import type { Series } from "./series";

export interface Study {
  /** Patient ID + StudyInstanceUID, so the same UID from two patients never merges. */
  key: string;
  studyInstanceUid: string;
  patientName: string | null;
  patientId: string | null;
  patientBirthDate: string | null;
  patientSex: string | null;
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  accessionNumber: string | null;
  modalities: string[];
  series: Series[];
  imageCount: number;
}
