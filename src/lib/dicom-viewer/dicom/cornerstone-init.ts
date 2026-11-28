import { init as initCore, isCornerstoneInitialized, cache, imageLoader, volumeLoader, cornerstoneStreamingImageVolumeLoader } from "@cornerstonejs/core";
import { init as initDicomLoader } from "@cornerstonejs/dicom-image-loader";
import { init as initTools } from "@cornerstonejs/tools";
import { registerMetadataProvider } from "./metadata-provider";
import { registerTools } from "../viewer/tool-manager";

/*
 * One-time setup of Cornerstone3D for the browser: rendering core, the DICOM
 * image loader (decoding in web workers, with WebAssembly codecs for JPEG,
 * JPEG 2000, JPEG-LS, HTJ2K and RLE), the volume loader and the tools.
 */

let ready: Promise<void> | null = null;

/** Image cache limit: a quarter of device memory, between 512 MB and 3 GB. */
function cacheBytes() {
  const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return Math.min(3 * 1024, Math.max(512, (gb * 1024) / 4)) * 1024 * 1024;
}

export function initCornerstone(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    if (!isCornerstoneInitialized()) initCore();
    initDicomLoader({
      maxWebWorkers: Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))),
      // The file-based loader keeps parsed files in a cache that is released when images are decached.
      useLegacyMetadataProvider: true,
    } as Parameters<typeof initDicomLoader>[0]);
    registerMetadataProvider();
    volumeLoader.registerVolumeLoader("cornerstoneStreamingImageVolume", cornerstoneStreamingImageVolumeLoader as never);
    volumeLoader.registerUnknownVolumeLoader(cornerstoneStreamingImageVolumeLoader as never);
    cache.setMaxCacheSize(cacheBytes());
    initTools();
    registerTools();
    void imageLoader;
  })();
  return ready;
}
