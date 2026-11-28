import { Enums, metaData } from "@cornerstonejs/core";
import { wadouri } from "@cornerstonejs/dicom-image-loader";
import { combineFrameInstanceDataset, getDirectFrameInformation } from "@cornerstonejs/dicom-image-loader/wadouri/combineFrameInstanceDataset";
import * as dicomParser from "dicom-parser";

/*
 * Answers Cornerstone's metadata requests from header-only datasets (the bytes
 * before the pixel data, read by the import worker). Volumes, measurements and
 * overlays therefore have geometry before any pixel data has loaded, and the
 * whole files are never held in memory just for their metadata. It falls back
 * to the loader's own provider for anything it doesn't know.
 */

const headers = new Map<number, ArrayBuffer>();
const parsed = new Map<number, dicomParser.DataSet>();

export function registerHeader(fileIndex: number, header: ArrayBuffer) {
  headers.set(fileIndex, header);
  parsed.delete(fileIndex);
}

export function forgetHeaders() {
  headers.clear();
  parsed.clear();
}

/** The header bytes of a file, as read by the import worker. */
export function headerBytes(imageId: string): ArrayBuffer | undefined {
  const match = /^dicomfile:(\d+)/.exec(imageId);
  return match ? headers.get(Number(match[1])) : undefined;
}

/** The parsed header for an image id, combined with its frame's functional groups for multi-frame files. */
export function headerDataSet(imageId: string): dicomParser.DataSet | undefined {
  const match = /^dicomfile:(\d+)(?:[&?]frame=(\d+))?/.exec(imageId);
  if (!match) return undefined;
  const index = Number(match[1]);
  let ds = parsed.get(index);
  if (!ds) {
    const bytes = headers.get(index);
    if (!bytes) return undefined;
    try {
      ds = dicomParser.parseDicom(new Uint8Array(bytes), { untilTag: "x7fe00010" });
    } catch {
      return undefined;
    }
    parsed.set(index, ds);
  }
  return match[2] ? (combineFrameInstanceDataset(Number(match[2]), ds) as dicomParser.DataSet) : ds;
}

function provider(type: string, imageId: string) {
  if (typeof imageId !== "string" || !imageId.startsWith("dicomfile:")) return undefined;
  if (type === Enums.MetadataModules.MULTIFRAME) {
    const base = imageId.replace(/[&?]frame=\d+.*/, "");
    const frame = Number(/[&?]frame=(\d+)/.exec(imageId)?.[1] ?? 1);
    return getDirectFrameInformation(headerDataSet(base), frame);
  }
  const ds = headerDataSet(imageId);
  if (!ds) return undefined;
  const result = wadouri.metaData.metadataForDataset(type, imageId, ds);
  if (type === Enums.MetadataModules.IMAGE_PLANE && result) return sanitisePlane(result as PlaneModule);
  return result;
}

type PlaneModule = { rowPixelSpacing?: number | null; columnPixelSpacing?: number | null; pixelSpacing?: number[] | null; usingDefaultValues?: boolean };

/**
 * Some files carry a pixel spacing of 0 (or garbage). Cornerstone's camera
 * can't work with that, so such images are shown with 1 unit per pixel and
 * measured in pixels, as if no spacing had been given.
 */
function sanitisePlane(plane: PlaneModule): PlaneModule {
  const ok = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;
  if (ok(plane.rowPixelSpacing) && ok(plane.columnPixelSpacing)) return plane;
  return { ...plane, rowPixelSpacing: 1, columnPixelSpacing: 1, pixelSpacing: null, usingDefaultValues: true };
}

let registered = false;
export function registerMetadataProvider() {
  if (registered) return;
  registered = true;
  // Above the loader's own provider (priority 0).
  metaData.addProvider(provider as Parameters<typeof metaData.addProvider>[0], 10000);
}
