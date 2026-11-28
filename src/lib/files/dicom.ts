import dicomParser from "dicom-parser";
import { encodeGreyPng } from "./png";

/** Largest single DICOM file accepted. Multi-frame files can be large. */
export const MAX_DICOM_FILE_BYTES = 200 * 1024 * 1024;

/** A DICOM Part 10 file has 128 bytes of preamble, then "DICM". */
export function isDicom(bytes: Uint8Array): boolean {
  return bytes.length >= 132 && bytes[128] === 0x44 && bytes[129] === 0x49 && bytes[130] === 0x43 && bytes[131] === 0x4d;
}

export type DicomSummary = {
  studyUid: string;
  seriesUid: string;
  sopInstanceUid: string;
  modality: string | null;
  studyDate: string | null;
  description: string | null;
  seriesDescription: string | null;
  seriesNumber: number | null;
  instanceNumber: number | null;
  patientName: string | null;
};

const MODALITY_NAMES: Record<string, string> = {
  MR: "MRI",
  CT: "CT",
  CR: "X-ray",
  DX: "X-ray",
  US: "Ultrasound",
  PT: "PET",
  NM: "Nuclear medicine",
  MG: "Mammography",
  XA: "Angiography",
};

export function modalityName(code: string | null): string {
  if (!code) return "Scan";
  return MODALITY_NAMES[code] ?? code;
}

/** "Nazarkhudoev^Shukhrat" -> "Shukhrat Nazarkhudoev" */
function personName(value: string | undefined): string | null {
  if (!value) return null;
  const [family, given] = value.split("^");
  const name = [given, family].filter(Boolean).join(" ").trim();
  return name || null;
}

/** "Shukhrat Nazarkhudoev" -> "Nazarkhudoev S", the short form shown under scans and reports. */
export function shortPersonName(fullName: string | null): string | null {
  if (!fullName) return null;
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? null;
  return `${parts[parts.length - 1]} ${parts[0]!.charAt(0)}`;
}

/** "20261212" -> "2026-12-12" */
function dicomDate(value: string | undefined): string | null {
  if (!value || !/^\d{8}$/.test(value)) return null;
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

/** Reads the study and series details from a DICOM file's header; stops before the pixel data. */
export function readDicomSummary(bytes: Uint8Array): DicomSummary | null {
  if (!isDicom(bytes)) return null;
  try {
    const data = dicomParser.parseDicom(bytes, { untilTag: "x7fe00010" });
    const text = (tag: string) => data.string(tag)?.trim() || undefined;
    const studyUid = text("x0020000d");
    const sopInstanceUid = text("x00080018");
    if (!studyUid || !sopInstanceUid) return null;
    const seriesNumber = Number.parseInt(text("x00200011") ?? "", 10);
    const instanceNumber = Number.parseInt(text("x00200013") ?? "", 10);
    return {
      studyUid,
      // Files without a series UID are kept together under their study.
      seriesUid: text("x0020000e") ?? studyUid,
      sopInstanceUid,
      modality: text("x00080060") ?? null,
      studyDate: dicomDate(text("x00080020")),
      description: text("x00081030") ?? null,
      seriesDescription: text("x0008103e") ?? null,
      seriesNumber: Number.isFinite(seriesNumber) ? seriesNumber : null,
      instanceNumber: Number.isFinite(instanceNumber) ? instanceNumber : null,
      patientName: personName(text("x00100010")),
    };
  } catch {
    return null;
  }
}

/** Transfer syntaxes whose pixel data is stored uncompressed, which is all previews can read. */
const UNCOMPRESSED = new Set(["1.2.840.10008.1.2", "1.2.840.10008.1.2.1"]);

export const THUMBNAIL_SIZE = 160;

/**
 * Renders a small greyscale preview of the first frame, using the file's own
 * window settings when it has them. Returns null for compressed or colour
 * images, which have no preview yet.
 */
export function renderDicomThumbnail(bytes: Uint8Array, size = THUMBNAIL_SIZE): Uint8Array | null {
  if (!isDicom(bytes)) return null;
  try {
    const data = dicomParser.parseDicom(bytes);
    const transferSyntax = data.string("x00020010")?.replace(/\0/g, "").trim();
    if (!transferSyntax || !UNCOMPRESSED.has(transferSyntax)) return null;
    const rows = data.uint16("x00280010");
    const cols = data.uint16("x00280011");
    const bits = data.uint16("x00280100");
    const signed = data.uint16("x00280103") === 1;
    const samples = data.uint16("x00280002") ?? 1;
    const photometric = data.string("x00280004")?.trim() ?? "MONOCHROME2";
    const pixel = data.elements.x7fe00010;
    if (!rows || !cols || !pixel || samples !== 1 || (bits !== 8 && bits !== 16)) return null;
    const bytesPerPixel = bits / 8;
    if (pixel.length < rows * cols * bytesPerPixel) return null;

    const view = new DataView(bytes.buffer, bytes.byteOffset + pixel.dataOffset, rows * cols * bytesPerPixel);
    const slope = Number.parseFloat(data.string("x00281053") ?? "1") || 1;
    const intercept = Number.parseFloat(data.string("x00281052") ?? "0") || 0;
    const value = (i: number) => {
      const raw =
        bits === 8 ? (signed ? view.getInt8(i) : view.getUint8(i)) : signed ? view.getInt16(i * 2, true) : view.getUint16(i * 2, true);
      return raw * slope + intercept;
    };

    // Window from the file ("40\400" means centre 40, width 400), else the full range.
    let low: number;
    let high: number;
    const centre = Number.parseFloat((data.string("x00281050") ?? "").split("\\")[0] ?? "");
    const width = Number.parseFloat((data.string("x00281051") ?? "").split("\\")[0] ?? "");
    if (Number.isFinite(centre) && Number.isFinite(width) && width > 1) {
      low = centre - width / 2;
      high = centre + width / 2;
    } else {
      low = Infinity;
      high = -Infinity;
      for (let i = 0; i < rows * cols; i++) {
        const v = value(i);
        if (v < low) low = v;
        if (v > high) high = v;
      }
      if (high <= low) high = low + 1;
    }

    const scale = Math.min(1, size / Math.max(rows, cols));
    const outW = Math.max(1, Math.round(cols * scale));
    const outH = Math.max(1, Math.round(rows * scale));
    const out = new Uint8Array(outW * outH);
    const invert = photometric === "MONOCHROME1";
    for (let y = 0; y < outH; y++) {
      const sy = Math.min(rows - 1, Math.floor(y / scale));
      for (let x = 0; x < outW; x++) {
        const sx = Math.min(cols - 1, Math.floor(x / scale));
        const v = Math.round(((value(sy * cols + sx) - low) / (high - low)) * 255);
        const clamped = Math.max(0, Math.min(255, v));
        out[y * outW + x] = invert ? 255 - clamped : clamped;
      }
    }
    return encodeGreyPng(outW, outH, out);
  } catch {
    return null;
  }
}

/** The largest side of a slice rendered for the viewer. */
export const VIEWER_SIZE = 1024;

/** A slice at viewer size (same rendering and limits as the thumbnail). */
export function renderDicomImage(bytes: Uint8Array): Uint8Array | null {
  return renderDicomThumbnail(bytes, VIEWER_SIZE);
}
