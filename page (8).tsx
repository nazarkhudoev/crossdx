import { ChevronRight, FileImage, FileText, MessageCircleQuestion, ScanLine, ShieldCheck, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AnswerForm } from "@/components/cases/answer-form";
import { CaseProgressCard } from "@/components/cases/case-progress";
import { CaseStatusBadge } from "@/components/cases/case-status";
import { CaseStatusBanner } from "@/components/cases/case-status-banner";
import { SpecialistList } from "@/components/cases/specialist-list";
import { db } from "@/lib/db";
import { caseHref } from "@/lib/cases/links";
import { modalityName } from "@/lib/files/dicom";
import { formatDateShort, formatDateTime, formatFileSize, plural } from "@/lib/format";
import { opinionProgress } from "@/lib/domain/cases";
import { getCaseForPatient, listCaseOpinions, listExpertQuestions } from "@/lib/queries/cases";
import { markRequestNotificationsRead } from "@/lib/services/notifications";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Case" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; review?: string }> };

const TABS = [
  { key: "request", label: "Request details" },
  { key: "questions", label: "Experts Questions" },
  { key: "report", label: "Experts Report" },
] as const;

const card = "rounded-[12px] border border-line bg-white";
const docText = "text-[15px] leading-[22px] whitespace-pre-wrap text-[#252b28]";

function initials(name: string) {
  return name
    .replace(/^(dr|prof)\.?\s+/i, "")
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default async function CasePage({ params, searchParams }: Props) {
  const { user } = await requirePatient();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const found = await getCaseForPatient(db, user.id, id);
  if (!found) notFound();
  if (found.status === "draft") redirect(caseHref(found));

  // Opening the case is reading its notices.
  await markRequestNotificationsRead(db, user.id, found.id);

  const tab = TABS.some((t) => t.key === query.tab) ? (query.tab as (typeof TABS)[number]["key"]) : "request";
  // Specialists' opinions reach the patient together with the final report.
  const delivered = found.status === "completed";
  const [opinions, expertQuestions] = await Promise.all([
    delivered ? listCaseOpinions(db, found.id) : Promise.resolve([]),
    found.case ? listExpertQuestions(db, found.id) : Promise.resolve([]),
  ]);
  const review = opinions.find((r) => r.id === query.review) ?? opinions[0];
  const finalReport = delivered ? found.case?.finalReport : null;
  const progress = opinionProgress(found.specialists);
  const unanswered = expertQuestions.filter((q) => !q.question.answer).length;
  const base = `/portal/cases/${found.id}`;

  return (
    <div className="flex min-h-screen flex-col bg-subtle">
      <header className="flex h-[76px] shrink-0 items-center justify-between border-b border-line bg-white px-[20px] lg:px-[120px]">
        <nav aria-label="Breadcrumb" className="flex items-center gap-[12px] text-[13px] leading-[20px] text-body">
          <Link href="/portal" className="hover:text-ink">
            Patient portal
          </Link>
          <ChevronRight size={14} strokeWidth={1.75} className="text-ink" />
          <Link href="/portal" className="hover:text-ink">
            Cases
          </Link>
        </nav>
        <p className="flex items-center gap-[8px] text-[12px] leading-[18px] text-body">
          <ShieldCheck size={16} strokeWidth={1.75} />
          Private &amp; secure
        </p>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-[24px] px-[20px] pt-[40px] pb-[48px] lg:px-[120px]">
        <div className="flex flex-wrap items-center gap-[14px]">
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Case #{found.number}</h1>
          <CaseStatusBadge status={found.status} />
        </div>

        <CaseStatusBanner
          id={found.id}
          status={found.status}
          submittedAt={found.submittedAt}
          openInvoiceId={found.openInvoiceId}
          specialists={progress.total}
          opinions={progress}
          cancelReason={found.case?.cancelReason ?? found.cancelReason}
        />

        <nav aria-label="Case sections" className="mt-[10px] flex gap-[4px] overflow-x-auto border-b border-line-strong sm:gap-[24px]">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Link
                key={t.key}
                href={t.key === "request" ? base : `${base}?tab=${t.key}`}
                aria-current={active ? "true" : undefined}
                scroll={false}
                className={`relative flex h-[52px] min-w-0 flex-1 items-center justify-center gap-[6px] px-[4px] text-center text-[13px] leading-[18px] font-medium sm:min-w-[156px] sm:flex-none sm:shrink-0 sm:px-[8px] sm:text-[14px] sm:leading-[20px] ${
                  active ? "text-action" : "text-body hover:text-ink"
                }`}
              >
                {t.label}
                {t.key === "questions" && unanswered > 0 && (
                  <span className="flex size-[18px] items-center justify-center rounded-full bg-action text-[11px] text-white">{unanswered}</span>
                )}
                {active && <span className="absolute inset-x-0 bottom-[-1px] h-[3px] bg-action" />}
              </Link>
            );
          })}
        </nav>

        {tab === "request" && (
          <div className="mt-[12px] flex flex-col gap-[24px] lg:flex-row lg:items-start">
            <div className="flex min-w-0 flex-col gap-[24px] lg:flex-1">
              <section className={`${card} flex flex-col gap-[16px] p-[28px]`}>
                <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Reason for Second Opinion</h2>
                <p className={docText}>{found.reason}</p>
              </section>
              <section className={`${card} flex flex-col gap-[24px] p-[28px]`}>
                <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Questions for your experts</h2>
                {found.questions.length === 0 ? (
                  <p className="text-[13px] leading-[20px] text-body">You didn&apos;t add any questions.</p>
                ) : (
                  found.questions.map((q, index) => (
                    <div key={q.id} className="flex flex-col gap-[8px]">
                      <p className="text-[13px] leading-[20px] font-medium text-action">Question {index + 1}</p>
                      <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{q.text}</p>
                    </div>
                  ))
                )}
              </section>
            </div>

            <aside className="flex w-full flex-col gap-[24px] lg:w-[400px] lg:shrink-0">
              <section className={`${card} flex flex-col gap-[20px] p-[24px]`}>
                <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Progress</h2>
                <CaseProgressCard status={found.status} events={found.events} />
              </section>
              {progress.total > 0 && (
                <section className={`${card} flex flex-col gap-[20px] p-[24px]`}>
                  <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Your specialists</h2>
                  <SpecialistList specialists={found.specialists} showProgress={found.status === "under_review"} />
                </section>
              )}
              <section className={`${card} flex flex-col gap-[24px] p-[24px]`}>
                <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Scans</h2>
                {found.scans.length === 0 ? (
                  <p className="text-[13px] leading-[20px] text-body">No scans were uploaded.</p>
                ) : (
                  found.scans.map((scan) => (
                    <div key={scan.id} className="flex gap-[16px]">
                      <span className="flex h-[70px] w-[104px] shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-[#111] text-white/70" aria-hidden>
                        {scan.thumbnailKey ? (
                          // eslint-disable-next-line @next/next/no-img-element -- private preview behind an authorized route
                          <img src={`/api/cases/${found.id}/scans/${scan.id}/thumbnail`} alt="" className="size-full object-contain" />
                        ) : (
                          <ScanLine size={26} strokeWidth={1.5} />
                        )}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
                        <p className="text-[16px] leading-[22px] font-semibold text-ink">
                          {modalityName(scan.modality)}
                          {scan.seriesDescription && <span className="font-normal text-body"> · {scan.seriesDescription}</span>}
                        </p>
                        <p className="text-[12px] leading-[18px] text-body">
                          {[scan.dicomPatientName, scan.studyDate ? formatDateShort(scan.studyDate) : null].filter(Boolean).join("  —  ") ||
                            "Study details not available"}
                        </p>
                        {scan.description && <p className="text-[13px] leading-[20px] text-body">{scan.description}</p>}
                        <p className="text-[12px] leading-[18px] text-muted">
                          {plural(scan.fileCount, "image file")} · {formatFileSize(scan.totalBytes)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </section>
              <section className={`${card} flex flex-col gap-[20px] p-[24px]`}>
                <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Reports</h2>
                {found.reports.length === 0 ? (
                  <p className="text-[13px] leading-[20px] text-body">No reports were uploaded.</p>
                ) : (
                  found.reports.map((report) => (
                    <Link
                      key={report.id}
                      href={`/portal/records/${report.id}`}
                      className="flex items-center gap-[12px] rounded-[12px] border border-line bg-subtle p-[14px] hover:bg-selected"
                    >
                      {report.mimeType === "application/pdf" ? (
                        <FileText size={24} strokeWidth={1.75} className="shrink-0 text-[#d93a2b]" />
                      ) : (
                        <FileImage size={24} strokeWidth={1.75} className="shrink-0 text-teal" />
                      )}
                      <span className="flex min-w-0 flex-col gap-[4px]">
                        <span className="truncate text-[14px] leading-[20px] font-medium text-ink">{report.title}</span>
                        <span className="text-[12px] leading-[18px] text-body">{formatDateShort(report.documentDate)}</span>
                        {report.summary && <span className="text-[12px] leading-[17px] text-body">{report.summary}</span>}
                      </span>
                    </Link>
                  ))
                )}
              </section>
            </aside>
          </div>
        )}

        {tab === "questions" && (
          <section className="mt-[12px] flex max-w-[776px] flex-col gap-[24px]">
            {expertQuestions.length === 0 ? (
              <div className={`${card} flex flex-col items-start gap-[14px] p-[28px]`}>
                <span className="flex size-[44px] items-center justify-center rounded-[8px] bg-icon-surface text-action">
                  <MessageCircleQuestion size={22} strokeWidth={1.75} />
                </span>
                <p className="text-[17px] leading-[24px] font-semibold text-ink">No questions from your experts</p>
                <p className="text-[13px] leading-[20px] text-body">
                  If an expert needs more information about your case, their question will appear here for you to answer.
                </p>
              </div>
            ) : (
              expertQuestions.map(({ question, expertName, expertSpecialty }) => (
                <article key={question.id} className={`${card} flex flex-col gap-[16px] p-[28px]`}>
                  <p className="text-[13px] leading-[20px] font-medium text-action">
                    {expertName} · {expertSpecialty} · {formatDateTime(question.askedAt)}
                  </p>
                  <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{question.question}</p>
                  {question.answer ? (
                    <div className="flex flex-col gap-[6px] rounded-[8px] bg-subtle px-[16px] py-[12px]">
                      <p className="text-[12px] leading-[18px] text-muted">Your answer · {question.answeredAt ? formatDateTime(question.answeredAt) : ""}</p>
                      <p className="text-[14px] leading-[20px] whitespace-pre-wrap text-ink">{question.answer}</p>
                    </div>
                  ) : (
                    <AnswerForm caseId={found.id} questionId={question.id} />
                  )}
                </article>
              ))
            )}
          </section>
        )}

        {tab === "report" &&
          (delivered && (finalReport || review) ? (
            <>
              {finalReport && (
                <section className={`${card} mt-[12px] flex flex-col gap-[16px] p-[28px] sm:p-[32px]`}>
                  <div className="flex flex-wrap items-center justify-between gap-[8px]">
                    <h2 className="text-[20px] leading-[28px] font-semibold text-ink">CrossDx final report</h2>
                    {found.case?.completedAt && <p className="text-[13px] leading-[20px] text-muted">Delivered {formatDateShort(found.case.completedAt)}</p>}
                  </div>
                  <p className={docText}>{finalReport}</p>
                </section>
              )}
              {review && (
              <>
              <h2 className="mt-[12px] text-[17px] leading-[24px] font-semibold text-ink">Specialists&apos; opinions</h2>
              <nav aria-label="Experts" className="flex gap-[4px] self-start overflow-x-auto border-b border-[#e4e4e7]">
                {opinions.map((r) => {
                  const active = r.id === review.id;
                  return (
                    <Link
                      key={r.id}
                      href={`${base}?tab=report&review=${r.id}`}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={`flex h-[44px] min-w-[150px] shrink-0 items-center justify-center rounded-[6px] px-[12px] text-[14px] leading-[20px] font-medium ${
                        active ? "bg-selected text-action" : "bg-subtle text-body hover:text-ink"
                      }`}
                    >
                      {r.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="mt-[8px] flex flex-col gap-[24px] lg:flex-row lg:items-start">
                <aside className={`${card} flex flex-col gap-[20px] p-[28px] lg:w-[304px] lg:shrink-0`}>
                  <span className="flex size-[56px] items-center justify-center rounded-full bg-badge text-[18px] font-medium text-action" aria-hidden>
                    {initials(review.expert.name)}
                  </span>
                  <div className="flex flex-col gap-[8px]">
                    <h2 className="text-[17px] leading-[24px] font-semibold text-ink">{review.expert.name}</h2>
                    <div className="flex flex-col gap-[12px]">
                      <p className="text-[14px] leading-[20px] font-medium text-action">{review.expert.subspecialty ?? review.expert.specialty}</p>
                      <p className="text-[13px] leading-[20px] text-body">
                        {review.expert.position}
                        {review.expert.position && review.expert.education && <br />}
                        {review.expert.education}
                      </p>
                      {review.expert.resumeUrl && (
                        <a href={review.expert.resumeUrl} target="_blank" rel="noreferrer" className="text-[14px] leading-[20px] font-medium text-action hover:underline">
                          View Resume
                        </a>
                      )}
                    </div>
                  </div>
                </aside>

                {review.kind === "radiology" ? (
                  <div className="flex min-w-0 flex-col gap-[24px] lg:flex-1">
                    <section className={`${card} flex flex-col gap-[20px] p-[32px]`}>
                      <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Radiologist review</h2>
                      <p className={docText}>{review.summary}</p>
                    </section>
                    {review.images.map((image) => (
                      <section key={image.id} className={`${card} flex flex-col gap-[20px] p-[32px]`}>
                        <h2 className="text-[17px] leading-[24px] font-semibold text-ink">{image.title}</h2>
                        {image.storageKey && (
                          // eslint-disable-next-line @next/next/no-img-element -- private image behind an authorized route
                          <img
                            src={`/api/cases/${found.id}/review-images/${image.id}`}
                            alt={image.title}
                            className="w-full rounded-[6px] bg-black object-contain"
                          />
                        )}
                        {image.findings && <p className={docText}>{image.findings}</p>}
                      </section>
                    ))}
                    {review.notes && (
                      <section className={`${card} flex flex-col gap-[20px] p-[32px]`}>
                        <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Additional notes</h2>
                        <p className={docText}>{review.notes}</p>
                      </section>
                    )}
                  </div>
                ) : (
                  <section className={`${card} flex min-w-0 flex-col gap-[24px] p-[32px] lg:flex-1`}>
                    <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Medical expert review</h2>
                    <p className={docText}>{review.summary}</p>
                    {review.notes && (
                      <>
                        <span className="h-px bg-line" />
                        <h2 className="text-[17px] leading-[24px] font-semibold text-ink">Review notes</h2>
                        <p className={docText}>{review.notes}</p>
                      </>
                    )}
                  </section>
                )}
              </div>
              </>
              )}
            </>
          ) : (
            <section className={`${card} mt-[12px] flex max-w-[776px] flex-col items-start gap-[14px] p-[28px]`}>
              <span className="flex size-[44px] items-center justify-center rounded-[8px] bg-icon-surface text-action">
                <Stethoscope size={22} strokeWidth={1.75} />
              </span>
              <p className="text-[17px] leading-[24px] font-semibold text-ink">
                {found.status === "cancelled" || found.status === "refunded" ? "This case was cancelled" : "Your final report isn't ready yet"}
              </p>
              <p className="text-[13px] leading-[20px] text-body">
                {found.status === "submitted"
                  ? "Our team is choosing the right specialists for your case."
                  : found.status === "pending_payment"
                    ? "Your specialists will start their review once the case is paid."
                    : found.status === "paid" || found.status === "preparing_review"
                      ? "We're preparing your records and coordinating your specialists."
                      : found.status === "under_review"
                        ? `${progress.submitted} of ${plural(progress.total, "opinion")} in.`
                        : found.status === "report_preparation"
                          ? "All opinions are in. We're preparing your final report."
                          : found.status === "cancelled" || found.status === "refunded"
                            ? "There is no report for a cancelled case."
                            : "Your final report will appear here."}{" "}
                {found.status !== "cancelled" && found.status !== "refunded" &&
                  "You'll get the CrossDx final report and each specialist's opinion here together, and we'll notify you when they're ready."}
              </p>
            </section>
          ))}
      </main>
    </div>
  );
}
