import type { ParsedDicomFile } from "../types/dicom";
import type { Series, SeriesImage } from "../types/series";
import type { Study } from "../types/study";
import { orderImages, orientationLabel, regularSpacing, sameOrientation, sliceNormal, dot } from "./image-ordering";

/*
 * Groups imported files into studies (patient + StudyInstanceUID) and series
 * (SeriesInstanceUID). A series is split where its images can't be shown as one
 * stack: each multi-frame object (an ultrasound clip) on its own, and images of
 * a different size or orientation (such as localisers) apart from the rest.
 */

export const imageIdFor = (fileIndex: number, frame: number | null) =>
  frame === null ? `dicomfile:${fileIndex}` : `dicomfile:${fileIndex}&frame=${frame}`;

const COLOUR = new Set(["RGB", "YBR_FULL", "YBR_FULL_422", "YBR_ICT", "YBR_RCT", "PALETTE COLOR", "YBR_PARTIAL_420"]);

function isColour(file: ParsedDicomFile) {
  return file.summary.samplesPerPixel > 1 || COLOUR.has(file.summary.photometricInterpretation ?? "");
}

function geometryKey(f: ParsedDicomFile) {
  const o = f.summary.imageOrientationPatient?.map((v) => v.toFixed(3)).join(",") ?? "none";
  return `${f.summary.rows}x${f.summary.columns}|${o}|${isColour(f) ? "c" : "m"}`;
}

function buildSeries(studyKey: string, files: ParsedDicomFile[], part: string | null, keySuffix: string): Series {
  const s = files[0]!.summary;
  const multi = files.length === 1 && s.numberOfFrames > 1;
  let images: SeriesImage[];
  let positions: number[] | null = null;
  if (multi) {
    const f = files[0]!;
    images = Array.from({ length: s.numberOfFrames }, (_, i) => ({
      imageId: imageIdFor(f.fileIndex, i + 1),
      fileIndex: f.fileIndex,
      frame: i + 1,
      instanceNumber: s.instanceNumber,
      sopInstanceUid: s.sopInstanceUid,
    }));
    if (s.framePositions && s.imageOrientationPatient && s.framePositions.length === s.numberOfFrames) {
      const normal = sliceNormal(s.imageOrientationPatient);
      positions = s.framePositions.map((p) => dot(p, normal));
    }
  } else {
    const { ordered, positions: p } = orderImages(files);
    positions = p;
    images = ordered.map((f) => ({
      imageId: imageIdFor(f.fileIndex, f.summary.numberOfFrames > 1 ? 1 : null),
      fileIndex: f.fileIndex,
      frame: f.summary.numberOfFrames > 1 ? 1 : null,
      instanceNumber: f.summary.instanceNumber,
      sopInstanceUid: f.summary.sopInstanceUid,
    }));
  }

  let reconstructable = false;
  let reason: string | null = null;
  let sliceSpacing: number | null = null;
  if (images.length < 3) reason = images.length === 1 ? "It is a single image" : "It has only two images";
  else if (s.modality === "SEG" || s.sopClassUid === "1.2.840.10008.5.1.4.1.1.66.4") reason = "Segmentation objects are shown as 2D images only";
  else if (isColour(files[0]!)) reason = "Colour images can't be reconstructed";
  else if (!s.imageOrientationPatient || !s.pixelSpacing) reason = "The images have no position or orientation";
  else if (!positions) reason = multi ? "This multi-frame object has no per-frame positions" : "The images have no position or orientation";
  else {
    const regular = regularSpacing(positions);
    if ("reason" in regular) reason = regular.reason;
    else {
      reconstructable = true;
      sliceSpacing = regular.spacing;
    }
  }

  return {
    key: `${studyKey}|${s.seriesInstanceUid}|${keySuffix}`,
    studyKey,
    seriesInstanceUid: s.seriesInstanceUid,
    seriesNumber: s.seriesNumber,
    seriesDescription: s.seriesDescription,
    modality: s.modality,
    frameOfReferenceUid: s.frameOfReferenceUid,
    images,
    imageIds: images.map((i) => i.imageId),
    part,
    orientation: orientationLabel(s.imageOrientationPatient),
    isMultiFrame: multi,
    frameRate: s.frameTime ? Math.round((1000 / s.frameTime) * 10) / 10 : null,
    reconstructable,
    reconstructableReason: reason,
    sliceSpacing,
    rows: s.rows,
    columns: s.columns,
    isColor: isColour(files[0]!),
    unsupported: files.find((f) => f.summary.unsupported)?.summary.unsupported ?? null,
  };
}

export function organiseStudies(files: Iterable<ParsedDicomFile>): Study[] {
  const studies = new Map<string, ParsedDicomFile[]>();
  const seenSop = new Set<string>();
  for (const f of files) {
    // The same instance imported twice is shown once.
    const sop = `${f.summary.studyInstanceUid}|${f.summary.sopInstanceUid}`;
    if (f.summary.sopInstanceUid && seenSop.has(sop)) continue;
    seenSop.add(sop);
    const key = `${f.summary.patientId ?? ""}|${f.summary.studyInstanceUid}`;
    let list = studies.get(key);
    if (!list) studies.set(key, (list = []));
    list.push(f);
  }

  const result: Study[] = [];
  for (const [studyKey, list] of studies) {
    const bySeries = new Map<string, ParsedDicomFile[]>();
    for (const f of list) {
      let s = bySeries.get(f.summary.seriesInstanceUid);
      if (!s) bySeries.set(f.summary.seriesInstanceUid, (s = []));
      s.push(f);
    }
    const series: Series[] = [];
    for (const files of bySeries.values()) {
      const multiFrame = files.filter((f) => f.summary.numberOfFrames > 1);
      const single = files.filter((f) => f.summary.numberOfFrames === 1);
      const groups = new Map<string, ParsedDicomFile[]>();
      for (const f of single) {
        const k = geometryKey(f);
        let g = groups.get(k);
        if (!g) groups.set(k, (g = []));
        g.push(f);
      }
      // Biggest group first, so localisers come after the main images.
      const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
      const parts = ordered.length + multiFrame.length;
      ordered.forEach(([k, g], i) => series.push(buildSeries(studyKey, g, parts > 1 ? `part ${i + 1} of ${parts}` : null, `s:${k}`)));
      multiFrame
        .sort((a, b) => (a.summary.instanceNumber ?? 0) - (b.summary.instanceNumber ?? 0) || a.path.localeCompare(b.path))
        .forEach((f, i) =>
          series.push(buildSeries(studyKey, [f], parts > 1 ? `${f.summary.modality === "US" ? "clip" : "object"} ${ordered.length + i + 1} of ${parts}` : null, `m:${f.summary.sopInstanceUid || f.fileIndex}`)),
        );
    }
    series.sort(
      (a, b) =>
        (a.seriesNumber ?? Number.MAX_SAFE_INTEGER) - (b.seriesNumber ?? Number.MAX_SAFE_INTEGER) ||
        (a.seriesDescription ?? "").localeCompare(b.seriesDescription ?? "") ||
        a.seriesInstanceUid.localeCompare(b.seriesInstanceUid),
      // (stable: the parts of one series keep their order)
    );
    const s = list[0]!.summary;
    result.push({
      key: studyKey,
      studyInstanceUid: s.studyInstanceUid,
      patientName: s.patientName,
      patientId: s.patientId,
      patientBirthDate: s.patientBirthDate,
      patientSex: s.patientSex,
      studyDate: s.studyDate,
      studyTime: s.studyTime,
      studyDescription: s.studyDescription,
      accessionNumber: s.accessionNumber,
      modalities: [...new Set(series.map((x) => x.modality).filter((m): m is string => Boolean(m)))],
      series,
      imageCount: series.reduce((n, x) => n + x.imageIds.length, 0),
    });
  }
  return result.sort((a, b) => (b.studyDate ?? "").localeCompare(a.studyDate ?? "") || (a.patientName ?? "").localeCompare(b.patientName ?? ""));
}

export { sameOrientation };
