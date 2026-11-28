import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScanViewer } from "@/components/viewer/scan-viewer";
import { SeriesPicker, seriesTitle } from "@/components/viewer/series-picker";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { canStaffOpenRequest, logAccess } from "@/lib/services/access";
import { listScanFrames, listScansWithFrameCounts } from "@/lib/services/specialist";

export const metadata: Metadata = { title: "Viewer" };
export const dynamic = "force-dynamic";

export default async function TeamViewerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scan?: string }> }) {
  const [{ id }, { scan: wanted }] = await Promise.all([params, searchParams]);
  const staff = await requireStaff(["admin", "case_manager"]);
  if (!(await canStaffOpenRequest(db, staff, id))) notFound();
  const scans = await listScansWithFrameCounts(db, id);
  const selected = scans.find((s) => s.id === wanted) ?? scans[0];
  if (!selected) notFound();
  const series = await listScanFrames(db, id, selected.id);
  if (!series) notFound();
  await logAccess(db, staff, { action: "scan.view", requestId: id, resourceId: selected.id });
  return (
    <>
      <Link href={`/team/requests/${id}`} className="flex items-center gap-[6px] self-start text-[13px] leading-[20px] text-body hover:text-ink">
        <ChevronLeft size={16} strokeWidth={1.75} /> Back to the case
      </Link>
      <SeriesPicker scans={scans} selectedId={selected.id} href={(scanId) => `/team/requests/${id}/viewer?scan=${scanId}`} />
      <ScanViewer key={selected.id} framesUrl={`/api/staff/requests/${id}/scans/${selected.id}/frames`} frames={series.frames} seriesTitle={seriesTitle(selected)} />
    </>
  );
}
