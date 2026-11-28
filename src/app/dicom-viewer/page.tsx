import type { Metadata } from "next";
import { DicomViewerLoader } from "@/components/dicom-viewer/DicomViewerLoader";

export const metadata: Metadata = {
  title: "DICOM Viewer",
  robots: { index: false, follow: false },
};

/** Standalone DICOM viewer. Independent of requests, cases and accounts: files are opened locally in the browser. */
export default function DicomViewerPage() {
  return <DicomViewerLoader />;
}
