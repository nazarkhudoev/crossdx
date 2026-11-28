"use client";

import { ArrowUp, Check, FileImage, FileText, Loader2, ScanLine, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { confirmCaseFilesAction, removeCaseReportAction, removeScanAction } from "@/app/actions";
import { FormError } from "@/components/ui/field";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from "@/lib/files/validate";
import { formatFileSize } from "@/lib/format";

export type ScanItem = {
  id: string;
  /** e.g. "CT · Body 1.000" */
  title: string;
  /** e.g. "Chorshanbiev N · 07 Oct 2026" */
  subtitle: string;
  fileCount: number;
  thumbnailUrl: string | null;
};
export type ReportItem = { id: string; title: string; subtitle: string; sizeBytes: number; summary: string | null; isImage: boolean };

type Progress = { done: number; total: number; added: number; duplicates: number; skipped: number; failed: number; message?: string };

/** Walks a dropped folder and returns every file inside it. */
async function filesFromDrop(items: DataTransferItemList): Promise<File[]> {
  const entries = [...items].map((item) => item.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => Boolean(e));
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      out.push(await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)));
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries returns results in batches until it returns an empty list.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (batch.length === 0) break;
      for (const child of batch) await walk(child);
    }
  };
  for (const entry of entries) await walk(entry);
  return out;
}

async function looksLikeDicom(file: File): Promise<boolean> {
  if (file.size < 132) return false;
  const magic = new Uint8Array(await file.slice(128, 132).arrayBuffer());
  return String.fromCharCode(...magic) === "DICM";
}

function DropZone({
  title,
  hint,
  onFiles,
  onBrowse,
  busy,
}: {
  title: string;
  hint?: string;
  onFiles: (files: File[]) => void;
  onBrowse: () => void;
  busy: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragging(false);
        onFiles(await filesFromDrop(e.dataTransfer.items));
      }}
      className={`flex min-h-[200px] w-full flex-col items-center justify-center gap-[10px] rounded-[12px] border border-dashed border-teal px-[16px] py-[28px] ${
        dragging ? "bg-[#e2f0f0]" : "bg-teal-surface"
      }`}
    >
      <span className="flex size-[36px] items-center justify-center rounded-[10px] bg-white text-teal">
        {busy ? <Loader2 size={17} strokeWidth={2.5} className="animate-spin" /> : <ArrowUp size={17} strokeWidth={2.5} />}
      </span>
      <p className="text-center text-[16px] leading-[22px] font-semibold text-teal-heading">{title}</p>
      <button
        type="button"
        onClick={onBrowse}
        disabled={busy}
        className="flex h-[38px] w-[132px] items-center justify-center rounded-[8px] border border-line bg-white text-[14px] leading-[20px] font-medium text-teal-heading hover:bg-subtle disabled:opacity-60"
      >
        Browse files
      </button>
      {hint && <p className="text-center text-[12px] leading-[18px] text-body">{hint}</p>}
    </div>
  );
}

export function CaseFilesForm({
  caseId,
  scans,
  reports,
  summariesOn,
}: {
  caseId: string;
  scans: ScanItem[];
  reports: ReportItem[];
  summariesOn: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(confirmCaseFilesAction.bind(null, caseId), undefined);
  const [scanProgress, setScanProgress] = useState<Progress | null>(null);
  const [reportProgress, setReportProgress] = useState<Progress | null>(null);
  const [removing, startRemoving] = useTransition();
  // An earlier error stops being shown once the patient changes something.
  const [stale, setStale] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const reportInput = useRef<HTMLInputElement>(null);
  const scanBusy = Boolean(scanProgress && scanProgress.done < scanProgress.total);
  const totalFiles = scans.reduce((sum, scan) => sum + scan.fileCount, 0);
  const reportBusy = Boolean(reportProgress && reportProgress.done < reportProgress.total);

  async function uploadScans(files: File[]) {
    if (files.length === 0) return;
    setStale(true);
    const progress: Progress = { done: 0, total: files.length, added: 0, duplicates: 0, skipped: 0, failed: 0 };
    setScanProgress({ ...progress });
    const queue = [...files];
    // Three uploads at a time keeps large folders moving without flooding the server.
    const worker = async () => {
      for (let file = queue.shift(); file; file = queue.shift()) {
        if (!(await looksLikeDicom(file))) {
          progress.skipped += 1;
        } else {
          const response = await fetch(`/api/cases/${caseId}/scans`, { method: "POST", body: file }).catch(() => null);
          const body = (await response?.json().catch(() => null)) as { status?: string; error?: string } | null;
          if (response?.ok && body?.status === "added") progress.added += 1;
          else if (response?.ok) progress.duplicates += 1;
          else {
            progress.failed += 1;
            progress.message = body?.error ?? progress.message;
          }
        }
        progress.done += 1;
        setScanProgress({ ...progress });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    router.refresh();
  }

  async function uploadReports(files: File[]) {
    if (files.length === 0) return;
    setStale(true);
    const progress: Progress = { done: 0, total: files.length, added: 0, duplicates: 0, skipped: 0, failed: 0 };
    setReportProgress({ ...progress });
    for (const file of files) {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        progress.failed += 1;
        progress.message = `"${file.name}" is not a PDF, JPG or PNG file`;
      } else if (file.size > MAX_FILE_BYTES) {
        progress.failed += 1;
        progress.message = `"${file.name}" is larger than 20 MB`;
      } else {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch(`/api/cases/${caseId}/reports`, { method: "POST", body }).catch(() => null);
        if (response?.ok) progress.added += 1;
        else {
          progress.failed += 1;
          progress.message = ((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "The upload failed";
        }
      }
      progress.done += 1;
      setReportProgress({ ...progress });
    }
    router.refresh();
  }

  const scanSummary = (p: Progress) => {
    if (p.done < p.total) return `Uploading ${p.done} of ${p.total} files…`;
    const parts = [`${p.added} ${p.added === 1 ? "file" : "files"} added`];
    if (p.duplicates) parts.push(`${p.duplicates} already uploaded`);
    if (p.skipped) parts.push(`${p.skipped} skipped (not DICOM)`);
    if (p.failed) parts.push(`${p.failed} failed${p.message ? `: ${p.message}` : ""}`);
    return parts.join(" · ");
  };

  const remove = (fn: () => Promise<void>) => startRemoving(async () => {
    await fn();
    router.refresh();
  });

  return (
    <form action={action} onSubmit={() => setStale(false)} className="flex w-full flex-col gap-[24px]">
      <section className="flex flex-col gap-[24px]" aria-labelledby="scans-heading">
        <div className="flex flex-col gap-[10px]">
          <h1 id="scans-heading" className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading">
            Upload your scans
          </h1>
          <p className="text-[15px] leading-[22px] text-body">
            Bring your health information together. Add records you&apos;d like to share with your care team.
          </p>
        </div>
        <DropZone
          title="Drag and drop your DICOM folder"
          hint="The folder from your scan's CD or download · Non-DICOM files are skipped"
          busy={scanBusy}
          onFiles={uploadScans}
          onBrowse={() => folderInput.current?.click()}
        />
        <input
          ref={folderInput}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a DICOM folder"
          // Lets the patient pick a whole folder, as scan CDs and downloads usually are.
          {...{ webkitdirectory: "", directory: "" }}
          onChange={(e) => {
            void uploadScans([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {(scanProgress || scans.length > 0) && (
          <div className="-mt-[8px] flex flex-col gap-[10px]">
            <p
              role="status"
              className={`text-[12px] leading-[18px] ${scanProgress?.failed && !scanBusy ? "text-danger" : "text-muted"}`}
            >
              {scanProgress && (scanBusy || scanProgress.skipped || scanProgress.failed || scanProgress.duplicates)
                ? scanSummary(scanProgress)
                : `${totalFiles} ${totalFiles === 1 ? "file was" : "files were"} added`}
            </p>
            {scans.length > 0 && (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-[20px]" aria-label="Uploaded scans">
                {scans.map((scan) => (
                  <li key={scan.id} className="group relative flex min-w-0 flex-col gap-[6px]">
                    <div className="flex aspect-[75/66] w-full items-center justify-center overflow-hidden rounded-[8px] bg-[#d9d9d9]">
                      {scan.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private preview behind an authorized route
                        <img src={scan.thumbnailUrl} alt="" className="size-full bg-black object-contain" />
                      ) : (
                        <ScanLine size={26} strokeWidth={1.5} className="text-[#8a918d]" aria-hidden />
                      )}
                    </div>
                    <p className="truncate text-[12px] leading-[16px] text-ink" title={`${scan.title} (${scan.fileCount})`}>
                      {scan.title} ({scan.fileCount})
                    </p>
                    <p className="truncate text-[11px] leading-[14px] text-[#6c6c6c]">{scan.subtitle}</p>
                    <button
                      type="button"
                      aria-label={`Remove ${scan.title}`}
                      disabled={removing}
                      onClick={() => remove(() => removeScanAction(caseId, scan.id))}
                      className="absolute top-[6px] right-[6px] flex size-[22px] items-center justify-center rounded-full bg-white/90 text-ink opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                    >
                      <X size={14} strokeWidth={2} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-[24px]" aria-labelledby="reports-heading">
        <div className="flex flex-col gap-[10px]">
          <h2 id="reports-heading" className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading">
            Upload your reports
          </h2>
          <p className="text-[15px] leading-[22px] text-body">Help the specialist understand the case better</p>
        </div>
        <DropZone
          title="Drag and drop your report files here"
          hint="PDF, JPG or PNG · Up to 20 MB per file"
          busy={reportBusy}
          onFiles={uploadReports}
          onBrowse={() => reportInput.current?.click()}
        />
        <input
          ref={reportInput}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose report files"
          onChange={(e) => {
            void uploadReports([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {reportProgress && (reportProgress.done < reportProgress.total || reportProgress.failed > 0) && (
          <p role="status" className={`-mt-[12px] text-[12px] leading-[18px] ${reportProgress.failed && !reportBusy ? "text-danger" : "text-body"}`}>
            {reportProgress.done < reportProgress.total
              ? `Uploading ${reportProgress.done + 1} of ${reportProgress.total}${summariesOn ? " and summarising" : ""}…`
              : reportProgress.message}
          </p>
        )}
        {reports.length > 0 && (
          <ul className="-mt-[8px] flex flex-col" aria-label="Uploaded reports">
            {reports.map((report, index) => (
              <li
                key={report.id}
                className={`flex flex-col gap-[10px] py-[12px] sm:flex-row sm:items-stretch ${index > 0 ? "border-t border-[#c4c4c4]" : ""}`}
              >
                <div className="flex min-h-[44px] items-center gap-[8px] rounded-[3px] border border-[#b4b4b4] px-[10px] py-[6px] sm:w-[272px] sm:shrink-0">
                  {report.isImage ? (
                    <FileImage size={18} strokeWidth={1.75} className="shrink-0 text-teal" />
                  ) : (
                    <FileText size={18} strokeWidth={1.75} className="shrink-0 text-[#d93a2b]" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[12px] leading-[16px] text-ink">{report.title}</span>
                    <span className="truncate text-[11px] leading-[14px] text-[#6c6c6c]">{report.subtitle}</span>
                  </span>
                  <span className="shrink-0 text-[11px] leading-[14px] text-[#797979]">{formatFileSize(report.sizeBytes)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${report.title}`}
                    disabled={removing}
                    onClick={() => remove(() => removeCaseReportAction(caseId, report.id))}
                    className="shrink-0 rounded-[4px] p-[1px] text-muted hover:bg-subtle hover:text-ink"
                  >
                    <X size={15} strokeWidth={1.75} />
                  </button>
                </div>
                <div className="flex min-h-[44px] flex-1 items-start gap-[8px] rounded-[8px] bg-[#efe8e8] px-[10px] py-[8px]">
                  <Sparkles size={13} strokeWidth={1.75} className="mt-[2px] shrink-0 text-[#8a6d6d]" aria-hidden />
                  <p className={`text-[12px] leading-[17px] ${report.summary ? "text-ink" : "text-[#7d7272]"}`}>
                    {report.summary ?? (summariesOn ? "No summary could be made for this file." : "AI summaries are not turned on yet.")}
                    {report.summary && <span className="sr-only"> (AI-generated summary)</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-col gap-[6px]">
        <label className="flex cursor-pointer items-start gap-[12px]">
          <input type="checkbox" name="confirmed" onChange={() => setStale(true)} className="peer sr-only" />
          <span className="flex size-[20px] shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-white text-transparent peer-checked:border-action peer-checked:bg-action peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action">
            <Check size={14} strokeWidth={3} />
          </span>
          <span className="text-[13px] leading-[20px] text-body">
            I confirm these files belong to me or someone I&apos;m authorized to represent, and I agree to share them with
            my care team.
          </span>
        </label>
        {!stale && state?.fieldErrors?.confirmed && (
          <p role="alert" className="text-[12px] leading-[18px] text-danger">
            {state.fieldErrors.confirmed}
          </p>
        )}
      </div>

      <FormError message={stale ? undefined : state?.error} />

      <div className="flex flex-col gap-[16px] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-[361px] flex-col gap-[3px]">
          <p className="text-[13px] leading-[20px] font-medium text-teal-heading">Your health information stays private</p>
          <p className="text-[12px] leading-[18px] text-body">Only upload records you&apos;re comfortable sharing with your care team.</p>
        </div>
        <button
          type="submit"
          disabled={pending || scanBusy || reportBusy}
          className="flex h-[48px] w-full items-center justify-center rounded-[8px] border border-line bg-action text-[14px] leading-[20px] font-medium text-white hover:bg-action-hover disabled:opacity-60 sm:w-[212px]"
        >
          {pending ? "Saving…" : "Continue"}
        </button>
      </div>
    </form>
  );
}
