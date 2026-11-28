import { ChevronLeft, FileImage, FileText, ScanLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptAssignmentAction, askPatientAction, declineMyAssignmentAction, removeOpinionImageAction } from "@/app/actions";
import { ImageUploadForm } from "@/components/specialist/image-upload-form";
import { OpinionEditor } from "@/components/specialist/opinion-editor";
import { TeamForm } from "@/components/team/team-form";
import { db } from "@/lib/db";
import { ASSIGNMENT_STATUS_LABELS } from "@/lib/domain/cases";
import { modalityName } from "@/lib/files/dicom";
import { formatDateShort, formatDateTime, plural } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { logAccess } from "@/lib/services/access";
import { NotFoundError } from "@/lib/services/errors";
import { getMyAssignment } from "@/lib/services/specialist";

export const metadata: Metadata = { title: "Case" };
export const dynamic = "force-dynamic";

const card = "flex flex-col gap-[14px] rounded-[12px] border border-line bg-white p-[24px]";
const h2 = "text-[17px] leading-[24px] font-semibold text-ink";
const note = "text-[13px] leading-[20px] text-body";

function age(dateOfBirth: string) {
  const born = new Date(dateOfBirth);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) years--;
  return years;
}

export default async function SpecialistAssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff(["specialist"]);
  const mine = await getMyAssignment(db, staff, id).catch((error) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  await logAccess(db, staff, { action: "case.view", requestId: mine.caseId, resourceId: mine.id });
  const accepted = mine.status === "reviewing" || mine.status === "submitted";
  const editing = mine.status === "reviewing" && mine.caseStatus === "under_review";
  const viewer = (scanId: string) => `/specialist/assignments/${mine.id}/viewer?scan=${scanId}`;
  const dicomViewer = (scanId?: string) => `/specialist/assignments/${mine.id}/dicom-viewer${scanId ? `?scan=${scanId}` : ""}`;

  return (
    <>
      <Link href="/specialist" className="flex items-center gap-[6px] self-start text-[13px] leading-[20px] text-body hover:text-ink">
        <ChevronLeft size={16} strokeWidth={1.75} /> My cases
      </Link>
      <div className="flex flex-wrap items-center gap-[14px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">
          Case #{mine.number} · {mine.label}
        </h1>
        <span className="rounded-[5px] bg-teal-surface px-[10px] py-[4px] text-[13px] leading-[20px] font-medium text-teal">
          {mine.status === "assigned" ? "New" : ASSIGNMENT_STATUS_LABELS[mine.status]}
        </span>
      </div>
      {mine.patient && (
        <p className="-mt-[16px] text-[14px] leading-[20px] text-body">
          {mine.patient.firstName} {mine.patient.lastName} · {mine.patient.gender === "male" ? "Male" : mine.patient.gender === "female" ? "Female" : "Gender not given"} ·{" "}
          {age(mine.patient.dateOfBirth)} years (born {formatDateShort(mine.patient.dateOfBirth)})
        </p>
      )}

      {mine.status === "assigned" && (
        <section className="flex flex-col gap-[14px] rounded-[12px] border border-teal/30 bg-teal-surface p-[24px]">
          <h2 className={h2}>Will you review this case?</h2>
          <p className={note}>Look through the reason, questions and files below. Accepting lets you write your opinion; if you can&apos;t take it on, decline and the CrossDx team will find someone else.</p>
          <div className="flex flex-wrap items-start gap-[16px]">
            <TeamForm action={acceptAssignmentAction.bind(null, mine.id)} buttons={[{ label: "Accept case", pendingLabel: "Accepting…" }]} />
            <details>
              <summary className="cursor-pointer pt-[10px] text-[13px] leading-[20px] text-danger">Decline…</summary>
              <TeamForm action={declineMyAssignmentAction.bind(null, mine.id)} buttons={[{ label: "Decline case", variant: "danger" }]} className="pt-[10px]">
                <input name="reason" required maxLength={500} placeholder="Reason, for the CrossDx team" aria-label="Reason" className="h-[40px] w-[300px] max-w-full rounded-[8px] border border-line bg-white px-[12px] text-[14px] text-ink" />
              </TeamForm>
            </details>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-[24px] lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-[24px] lg:flex-1">
          <section className={card}>
            <h2 className={h2}>Reason for second opinion</h2>
            <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{mine.reason}</p>
          </section>
          <section className={card}>
            <h2 className={h2}>Patient&apos;s questions</h2>
            {mine.questions.length === 0 ? (
              <p className={note}>No questions.</p>
            ) : (
              <ol className="flex list-decimal flex-col gap-[8px] pl-[20px] text-[15px] leading-[22px] text-ink">
                {mine.questions.map((q) => (
                  <li key={q.id}>{q.text}</li>
                ))}
              </ol>
            )}
          </section>

          {accepted && (
            <section className={card}>
              <h2 className={h2}>Your opinion</h2>
              {editing ? (
                <OpinionEditor assignmentId={mine.id} summary={mine.summary ?? ""} notes={mine.notes ?? ""} imageCount={mine.images.length} />
              ) : (
                <>
                  <p className="text-[13px] leading-[20px] text-muted">Submitted {mine.submittedAt ? formatDateTime(mine.submittedAt) : ""}</p>
                  <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{mine.summary}</p>
                  {mine.notes && <p className="text-[14px] leading-[21px] whitespace-pre-wrap text-body">{mine.notes}</p>}
                </>
              )}
            </section>
          )}

          {accepted && (
            <section className={card}>
              <h2 className={h2}>Images in your opinion ({mine.images.length})</h2>
              {mine.images.length === 0 && (
                <p className={note}>{editing ? "Capture annotated slices from the viewer, or add a picture below." : "No images."}</p>
              )}
              <ul className="grid gap-[14px] sm:grid-cols-2">
                {mine.images.map((image) => (
                  <li key={image.id} className="flex flex-col gap-[8px] rounded-[10px] border border-line p-[12px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/staff/opinion-images/${image.id}`} alt={image.title} className="aspect-square w-full rounded-[6px] bg-ink object-contain" />
                    <p className="text-[14px] leading-[20px] font-medium text-ink">{image.title}</p>
                    {image.findings && <p className="text-[13px] leading-[19px] whitespace-pre-wrap text-body">{image.findings}</p>}
                    {editing && (
                      <TeamForm action={removeOpinionImageAction.bind(null, mine.id, image.id)} buttons={[{ label: "Remove", variant: "danger", pendingLabel: "Removing…" }]} />
                    )}
                  </li>
                ))}
              </ul>
              {editing && (
                <details className="rounded-[10px] bg-subtle p-[16px]">
                  <summary className="cursor-pointer text-[14px] leading-[20px] font-medium text-action">Add a picture from your computer</summary>
                  <div className="pt-[12px]">
                    <ImageUploadForm assignmentId={mine.id} />
                  </div>
                </details>
              )}
            </section>
          )}

          {accepted && (
            <section className={card}>
              <h2 className={h2}>Questions to the patient</h2>
              {mine.asked.length === 0 && <p className={note}>If you need more information, ask the patient here. They&apos;re notified in their portal.</p>}
              {mine.asked.map((q) => (
                <div key={q.id} className="flex flex-col gap-[4px] text-[14px] leading-[21px]">
                  <p className="text-ink">
                    <span className="font-medium">You:</span> {q.question} <span className="text-[12px] text-muted">· {formatDateTime(q.askedAt)}</span>
                  </p>
                  <p className={q.answer ? "text-body" : "text-muted"}>{q.answer ? `Patient: ${q.answer}` : "Waiting for the patient's answer"}</p>
                </div>
              ))}
              {editing && (
                <TeamForm action={askPatientAction.bind(null, mine.id)} buttons={[{ label: "Ask the patient", variant: "secondary", pendingLabel: "Sending…" }]} success="Question sent." resetOnSuccess>
                  <textarea name="question" required rows={2} maxLength={2000} aria-label="Question for the patient" className="rounded-[8px] border border-line bg-white p-[10px] text-[14px] text-ink" />
                </TeamForm>
              )}
            </section>
          )}
        </div>

        <aside className="flex w-full flex-col gap-[24px] lg:w-[380px] lg:shrink-0">
          <section className={card}>
            <div className="flex items-center justify-between gap-[12px]">
              <h2 className={h2}>Scans</h2>
              {mine.scans.length > 0 && (
                <Link href={dicomViewer()} className="text-[13px] leading-[20px] font-medium text-action hover:underline">
                  Open all in DICOM viewer
                </Link>
              )}
            </div>
            {mine.scans.length === 0 ? (
              <p className={note}>No scans were uploaded.</p>
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {mine.scans.map((s) => (
                  <li key={s.id} className="flex flex-col gap-[6px] rounded-[8px] border border-line p-[8px]">
                    <Link href={dicomViewer(s.id)} className="flex items-center gap-[12px] rounded-[6px] hover:bg-subtle">
                      {s.thumbnailKey ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/staff/requests/${mine.caseId}/scans/${s.id}/thumbnail`} alt="" className="size-[56px] shrink-0 rounded-[4px] bg-ink object-cover" />
                      ) : (
                        <span className="flex size-[56px] shrink-0 items-center justify-center rounded-[4px] bg-[#d9d9d9] text-body">
                          <ScanLine size={22} strokeWidth={1.5} />
                        </span>
                      )}
                      <span className="flex min-w-0 flex-col text-[13px] leading-[19px]">
                        <span className="font-medium text-ink">
                          {modalityName(s.modality)} · {s.seriesDescription ?? s.description ?? `Series ${s.seriesNumber ?? ""}`}
                        </span>
                        <span className="text-body">
                          {plural(s.fileCount, "image")}
                          {s.studyDate && ` · ${formatDateShort(s.studyDate)}`}
                        </span>
                        <span className="text-action">Open in DICOM viewer</span>
                      </span>
                    </Link>
                    <Link href={viewer(s.id)} className="self-start pl-[68px] text-[12px] leading-[18px] text-body hover:text-ink hover:underline">
                      Quick view
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={card}>
            <h2 className={h2}>Reports</h2>
            {mine.reports.length === 0 ? (
              <p className={note}>No reports.</p>
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {mine.reports.map((r) => (
                  <li key={r.id}>
                    <a
                      href={`/api/staff/requests/${mine.caseId}/records/${r.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-start gap-[10px] rounded-[8px] border border-line p-[10px] text-[13px] leading-[19px] hover:bg-subtle"
                    >
                      {r.mimeType === "application/pdf" ? (
                        <FileText size={20} strokeWidth={1.75} className="mt-[1px] shrink-0 text-[#d93a2b]" />
                      ) : (
                        <FileImage size={20} strokeWidth={1.75} className="mt-[1px] shrink-0 text-teal" />
                      )}
                      <span className="flex flex-col">
                        <span className="font-medium text-ink">{r.title}</span>
                        {r.documentDate && <span className="text-body">{formatDateShort(r.documentDate)}</span>}
                        {r.summary && <span className="text-body">{r.summary}</span>}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}
