/// <reference lib="webworker" />
import * as dicomParser from "dicom-parser";
import type { DicomHeaderSummary, ImportFailureReason } from "../types/dicom";
import { summariseHeader } from "./header-summary";

/*
 * Parses DICOM headers off the main thread. It reads only the start of each
 * file (more if the header is long), stops at the pixel data and returns a
 * summary plus the header bytes, which the metadata provider parses again when
 * Cornerstone asks for metadata. Pixel data is read later by the image loader.
 */

export type ParseRequest = { id: number; file: File };
export type ParseResponse =
  | { id: number; ok: true; summary: DicomHeaderSummary; header: ArrayBuffer }
  | { id: number; ok: false; reason: ImportFailureReason; message: string };

const FIRST_READ = 1024 * 1024;
const PIXEL_DATA = "x7fe00010";

function parse(bytes: Uint8Array) {
  return dicomParser.parseDicom(bytes, { untilTag: PIXEL_DATA });
}

async function handle({ id, file }: ParseRequest): Promise<ParseResponse> {
  if (file.size < 132) return { id, ok: false, reason: "not-dicom", message: "Too small to be a DICOM file" };
  let bytes = new Uint8Array(await file.slice(0, Math.min(file.size, FIRST_READ)).arrayBuffer());
  if (String.fromCharCode(bytes[128]!, bytes[129]!, bytes[130]!, bytes[131]!) !== "DICM") {
    return { id, ok: false, reason: "not-dicom", message: "Not a DICOM Part 10 file (no DICM prefix)" };
  }
  let dataSet: dicomParser.DataSet;
  try {
    dataSet = parse(bytes);
    // The first read ended inside the header: read the whole file and try again.
    if (!dataSet.elements[PIXEL_DATA] && bytes.length < file.size) throw new Error("header longer than first read");
  } catch (error) {
    if (bytes.length >= file.size) return { id, ok: false, reason: "corrupt", message: errorText(error) };
    bytes = new Uint8Array(await file.arrayBuffer());
    try {
      dataSet = parse(bytes);
    } catch (again) {
      return { id, ok: false, reason: "corrupt", message: errorText(again) };
    }
  }
  const pixelData = dataSet.elements[PIXEL_DATA];
  if (!pixelData) {
    const sopClass = dataSet.string("x00080016") ?? dataSet.string("x00020002") ?? "";
    return { id, ok: false, reason: "no-pixel-data", message: sopClass === "1.2.840.10008.1.3.10" ? "DICOMDIR index file" : "No image in this file (for example a report or index)" };
  }
  // An uncompressed image whose pixel data runs past the end of the file was cut short.
  const declared = pixelData.length;
  if (declared > 0 && declared !== 0xffffffff && pixelData.dataOffset + declared > file.size) {
    return { id, ok: false, reason: "corrupt", message: "The file is truncated: its image data is incomplete" };
  }
  const summary = summariseHeader(dataSet);
  if (!summary.rows || !summary.columns) return { id, ok: false, reason: "corrupt", message: "The image has no size (Rows/Columns)" };
  const header = bytes.slice(0, pixelData.dataOffset).buffer;
  return { id, ok: true, summary, header };
}

function errorText(error: unknown) {
  const text = typeof error === "string" ? error : error instanceof Error ? error.message : String(error);
  return `Could not read the DICOM header: ${text.replace(/^dicomParser\.\w+: /, "")}`.slice(0, 300);
}

self.onmessage = async (event: MessageEvent<ParseRequest>) => {
  let response: ParseResponse;
  try {
    response = await handle(event.data);
  } catch (error) {
    response = { id: event.data.id, ok: false, reason: "corrupt", message: errorText(error) };
  }
  if (response.ok) (self as DedicatedWorkerGlobalScope).postMessage(response, [response.header]);
  else (self as DedicatedWorkerGlobalScope).postMessage(response);
};
