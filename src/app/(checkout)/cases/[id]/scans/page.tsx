import type { Metadata } from "next";
import { CaseFilesForm } from "@/components/cases/case-files-form";
import { CaseProgress } from "@/components/registration/progress";
import { RegistrationShell } from "@/components/registration/shell";
import { loadDraftCase } from "@/lib/cases/load";
import { requirePatient } from "@/lib/session";
import { getSummarizer } from "@/lib/summaries";
import { modalityName, shortPersonName } from "@/lib/files/dicom";
import { formatDateShort } from "@/lib/format";

export const metadata: Metadata = { title: "Upload scans and reports" };

export default async function CaseScansPage({ params }: { params: Promise<{ id: string }> }) {
  const draft = await loadDraftCase((await params).id);
  const { profile } = await requirePatient();
  const patientShort = `${profile.lastName} ${profile.firstName.charAt(0)}`;

  return (
    <RegistrationShell context="UPLOAD MED FILES" prompt="none">
      <div className="flex w-full max-w-[704px] flex-col gap-[24px] py-[8px]">
        <div className="mx-auto w-full max-w-[612px]">
          <CaseProgress current={1} />
        </div>
        <CaseFilesForm
          caseId={draft.id}
          scans={draft.scans.map((scan) => ({
            id: scan.id,
            title: [modalityName(scan.modality), scan.seriesDescription ?? scan.description ?? (scan.seriesNumber ? `Series ${scan.seriesNumber}` : null)]
              .filter(Boolean)
              .join(" · "),
            subtitle: [shortPersonName(scan.dicomPatientName), scan.studyDate ? formatDateShort(scan.studyDate) : null].filter(Boolean).join(" · "),
            fileCount: scan.fileCount,
            thumbnailUrl: scan.thumbnailKey ? `/api/cases/${draft.id}/scans/${scan.id}/thumbnail` : null,
          }))}
          reports={draft.reports.map((r) => ({
            id: r.id,
            title: r.title,
            subtitle: `${patientShort} · ${formatDateShort(r.documentDate)}`,
            sizeBytes: r.sizeBytes,
            summary: r.summary,
            isImage: r.mimeType !== "application/pdf",
          }))}
          summariesOn={getSummarizer() !== null}
        />
      </div>
    </RegistrationShell>
  );
}
