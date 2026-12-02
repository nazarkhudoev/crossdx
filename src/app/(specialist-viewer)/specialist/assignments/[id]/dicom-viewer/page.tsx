import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseDicomViewer } from "@/components/specialist/case-dicom-viewer";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { logAccess } from "@/lib/services/access";
import { NotFoundError } from "@/lib/services/errors";
import { getMyAssignment, listRequestScanFiles } from "@/lib/services/specialist";

export const metadata: Metadata = { title: "DICOM viewer · CrossDx", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * The case's scans in the full-screen DICOM viewer. Outside the specialist
 * layout on purpose: the viewer needs the whole window. Same access rules as
 * the case page; opening is logged once for each series loaded.
 */
export default async function SpecialistDicomViewerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scan?: string }> }) {
  const [{ id }, { scan: wanted }] = await Promise.all([params, searchParams]);
  const staff = await requireStaff(["specialist"]);
  const mine = await getMyAssignment(db, staff, id).catch((error) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  if (!mine.scans.length) notFound();
  const files = await listRequestScanFiles(db, mine.caseId);
  await Promise.all(mine.scans.map((s) => logAccess(db, staff, { action: "scan.view", requestId: mine.caseId, resourceId: s.id })));
  const selected = mine.scans.find((s) => s.id === wanted);
  const editing = mine.status === "reviewing" && mine.caseStatus === "under_review";
  return (
    <CaseDicomViewer
      assignmentId={mine.id}
      title={`Case #${mine.number} · ${mine.label}`}
      backHref={`/specialist/assignments/${mine.id}`}
      files={files.map((f, i) => ({ url: `/api/staff/requests/${mine.caseId}/scans/${f.scanId}/files/${f.id}`, name: `${String(i + 1).padStart(5, "0")}.dcm`, size: f.sizeBytes, seriesUid: f.seriesUid }))}
      initialSeriesUid={selected?.seriesUid ?? null}
      canCapture={editing}
    />
  );
}
