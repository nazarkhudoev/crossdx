"use client";

import { useMemo } from "react";
import { DicomViewerLoader } from "@/components/dicom-viewer/DicomViewerLoader";
import type { RemoteFile, ViewerSource } from "@/lib/dicom-viewer/types/source";
import { uploadOpinionImage } from "./image-upload-form";

/**
 * A case's scans in the DICOM viewer. The viewer downloads the original files
 * into the browser; while the specialist is writing their opinion, screenshots
 * can be added to it straight from the viewer.
 */
export function CaseDicomViewer({
  assignmentId,
  title,
  backHref,
  files,
  initialSeriesUid,
  canCapture,
}: {
  assignmentId: string;
  title: string;
  backHref: string;
  files: RemoteFile[];
  initialSeriesUid: string | null;
  canCapture: boolean;
}) {
  const source = useMemo<ViewerSource>(
    () => ({
      title,
      backHref,
      backLabel: "Back to the case",
      files,
      initialSeriesUid,
      // Originals are downloaded from the case page, where each download is logged.
      allowOriginalDownload: false,
      capture: canCapture ? { label: "Export to case report", save: (png, imageTitle) => uploadOpinionImage(assignmentId, png, imageTitle, "", "viewer-capture.png") } : undefined,
    }),
    [assignmentId, title, backHref, files, initialSeriesUid, canCapture],
  );
  return <DicomViewerLoader source={source} />;
}
