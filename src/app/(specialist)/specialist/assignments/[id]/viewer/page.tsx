import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScanViewer } from "@/components/viewer/scan-viewer";
import { SeriesPicker, seriesTitle } from "@/components/viewer/series-picker";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/session";
import { logAccess } from "@/lib/services/access";
import { NotFoundError } from "@/lib/services/errors";
import { getMyAssignment, listScanFrames } from "@/lib/services/specialist";

export const metadata: Metadata = { title: "Viewer" };
export const dynamic = "force-dynamic";

export default async function SpecialistViewerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scan?: string }> }) {
  const [{ id }, { scan: wanted }] = await Promise.all([params, searchParams]);
  const staff = await requireStaff(["specialist"]);
  const mine = await getMyAssignment(db, staff, id).catch((error) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const selected = mine.scans.find((s) => s.id === wanted) ?? mine.scans[0];
  if (!selected) notFound();
  const series = await listScanFrames(db, mine.caseId, selected.id);
  if (!series) notFound();
  await logAccess(db, staff, { action: "scan.view", requestId: mine.caseId, resourceId: selected.id });
  const back = `/specialist/assignments/${mine.id}`;
  const editing = mine.status === "reviewing" && mine.caseStatus === "under_review";
  return (
    <>
      <Link href={back} className="flex items-center gap-[6px] self-start text-[13px] leading-[20px] text-body hover:text-ink">
        <ChevronLeft size={16} strokeWidth={1.75} /> Case #{mine.number} · {mine.label}
      </Link>
      <SeriesPicker scans={mine.scans} selectedId={selected.id} href={(scanId) => `/specialist/assignments/${mine.id}/viewer?scan=${scanId}`} />
      <ScanViewer
        key={selected.id}
        framesUrl={`/api/staff/requests/${mine.caseId}/scans/${selected.id}/frames`}
        frames={series.frames}
        seriesTitle={seriesTitle(selected)}
        capture={editing ? { assignmentId: mine.id, backHref: back } : undefined}
      />
    </>
  );
}
