import { describe, expect, it } from "vitest";
import * as dicomParser from "dicom-parser";
import { summariseHeader } from "@/lib/dicom-viewer/dicom/header-summary";
import { orderImages, orientationLabel, regularSpacing } from "@/lib/dicom-viewer/dicom/image-ordering";
import { imageIdFor, organiseStudies } from "@/lib/dicom-viewer/dicom/study-organizer";
import { edgeLabels } from "@/lib/dicom-viewer/viewer/orientation";
import type { DicomHeaderSummary, ParsedDicomFile } from "@/lib/dicom-viewer/types/dicom";
import { makeDicom } from "../helpers";

const AXIAL = [1, 0, 0, 0, 1, 0] as DicomHeaderSummary["imageOrientationPatient"];

function summary(over: Partial<DicomHeaderSummary>): DicomHeaderSummary {
  return {
    sopInstanceUid: "1.2.3",
    sopClassUid: "1.2.840.10008.5.1.4.1.1.2",
    transferSyntaxUid: "1.2.840.10008.1.2.1",
    patientName: "Anon^Test",
    patientId: "P1",
    patientBirthDate: null,
    patientSex: null,
    studyInstanceUid: "1.2.study",
    studyDate: "20260101",
    studyTime: null,
    studyDescription: "Study",
    accessionNumber: null,
    seriesInstanceUid: "1.2.series",
    seriesNumber: 1,
    seriesDescription: "Axial",
    modality: "CT",
    frameOfReferenceUid: "1.2.for",
    instanceNumber: 1,
    numberOfFrames: 1,
    rows: 256,
    columns: 256,
    samplesPerPixel: 1,
    photometricInterpretation: "MONOCHROME2",
    imagePositionPatient: [0, 0, 0],
    imageOrientationPatient: AXIAL,
    framePositions: null,
    pixelSpacing: [0.8, 0.8],
    sliceThickness: 1,
    sliceLocation: null,
    acquisitionNumber: null,
    frameTime: null,
    unsupported: null,
    ...over,
  };
}

let nextIndex = 0;
function file(over: Partial<DicomHeaderSummary>, path = `f${nextIndex}`): ParsedDicomFile {
  return { fileIndex: nextIndex++, fileName: path, path, sizeBytes: 1000, summary: summary(over) };
}

describe("DICOM viewer: reading headers", () => {
  it("summarises the fields used to group and label images", () => {
    const bytes = makeDicom({ studyUid: "1.2.9", sopUid: "1.2.9.1", seriesUid: "1.2.9.2", seriesNumber: 4, instanceNumber: 7, modality: "MR", patientName: "Doe^Jane", image: { rows: 4, cols: 6 } });
    const s = summariseHeader(dicomParser.parseDicom(bytes, { untilTag: "x7fe00010" }));
    expect(s).toMatchObject({ studyInstanceUid: "1.2.9", seriesInstanceUid: "1.2.9.2", sopInstanceUid: "1.2.9.1", seriesNumber: 4, instanceNumber: 7, modality: "MR", patientName: "Doe^Jane", rows: 4, columns: 6, numberOfFrames: 1 });
  });
});

describe("DICOM viewer: slice order", () => {
  it("orders by position along the slice normal, not by file name", () => {
    const files = [3, 0, 4, 1, 2].map((k) => file({ imagePositionPatient: [0, 0, k * 2], instanceNumber: k + 1, sopInstanceUid: `s${k}` }, `IMG${9 - k}`));
    const { ordered, byGeometry } = orderImages(files);
    expect(byGeometry).toBe(true);
    expect(ordered.map((f) => f.summary.imagePositionPatient![2])).toEqual([0, 2, 4, 6, 8]);
  });

  it("keeps the direction the instance numbers run in", () => {
    // Instance 1 is the highest slice (head first): the stack should start there.
    const files = [0, 1, 2, 3].map((k) => file({ imagePositionPatient: [0, 0, k], instanceNumber: 4 - k, sopInstanceUid: `r${k}` }));
    expect(orderImages(files).ordered.map((f) => f.summary.instanceNumber)).toEqual([1, 2, 3, 4]);
  });

  it("falls back to instance number, then a natural path order", () => {
    const files = [file({ imagePositionPatient: null, instanceNumber: null }, "img10"), file({ imagePositionPatient: null, instanceNumber: 2 }, "a"), file({ imagePositionPatient: null, instanceNumber: null }, "img9")];
    expect(orderImages(files).ordered.map((f) => f.path)).toEqual(["a", "img9", "img10"]);
  });

  it("recognises regular spacing and the plane", () => {
    expect(regularSpacing([0, 1.25, 2.5, 3.75])).toEqual({ spacing: 1.25 });
    expect(regularSpacing([0, 1, 5, 6])).toHaveProperty("reason");
    expect(orientationLabel([1, 0, 0, 0, 1, 0])).toBe("Axial");
    expect(orientationLabel([1, 0, 0, 0, 0, -1])).toBe("Coronal");
    expect(orientationLabel([0, 1, 0, 0, 0, -1])).toBe("Sagittal");
    expect(orientationLabel([0.7, 0.7, 0, 0, 0, -1])).toBe("Oblique");
  });
});

describe("DICOM viewer: studies and series", () => {
  it("groups by patient, study and series, and splits localisers and multi-frame clips", () => {
    const axial = [0, 1, 2, 3].map((k) => file({ imagePositionPatient: [0, 0, k], instanceNumber: k + 1, sopInstanceUid: `ax${k}` }));
    const localiser = file({ imageOrientationPatient: [1, 0, 0, 0, 0, -1], rows: 512, columns: 512, sopInstanceUid: "loc", instanceNumber: 99 });
    const clips = [1, 2].map((n) => file({ seriesInstanceUid: "1.2.us", modality: "US", numberOfFrames: 30, samplesPerPixel: 3, photometricInterpretation: "RGB", imageOrientationPatient: null, imagePositionPatient: null, sopInstanceUid: `clip${n}`, instanceNumber: n, frameTime: 40 }));
    const otherPatient = file({ patientId: "P2", sopInstanceUid: "other" });
    const duplicate = { ...axial[0]!, fileIndex: nextIndex++ };
    const studies = organiseStudies([...axial, localiser, ...clips, otherPatient, duplicate]);
    expect(studies).toHaveLength(2);
    const main = studies.find((s) => s.patientId === "P1")!;
    expect(main.series.map((s) => [s.seriesInstanceUid, s.imageIds.length, s.part])).toEqual([
      ["1.2.series", 4, "part 1 of 2"],
      ["1.2.series", 1, "part 2 of 2"],
      ["1.2.us", 30, "clip 1 of 2"],
      ["1.2.us", 30, "clip 2 of 2"],
    ]);
    const [stack, , clip] = main.series;
    expect(stack!.reconstructable).toBe(true);
    expect(stack!.sliceSpacing).toBeCloseTo(1);
    expect(clip!.isMultiFrame).toBe(true);
    expect(clip!.frameRate).toBe(25);
    expect(clip!.imageIds[2]).toBe(imageIdFor(clips[0]!.fileIndex, 3));
    expect(clip!.reconstructable).toBe(false);
    expect(main.imageCount).toBe(65);
  });
});

describe("DICOM viewer: orientation letters", () => {
  it("labels the edges of a standard axial view", () => {
    expect(edgeLabels([0, -1, 0], [0, 0, -1])).toEqual({ top: "A", bottom: "P", right: "L", left: "R" });
  });
});
