import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addAssignmentAction,
  cancelAction,
  chooseSpecialistsAction,
  createExampleOpinionsAction,
  declineAssignmentAction,
  saveFinalReportAction,
  startReviewAction,
} from "@/app/actions";
import { CaseProgressCard } from "@/components/cases/case-progress";
import { CaseStatusBadge } from "@/components/cases/case-status";
import { AddExpertForm } from "@/components/team/add-expert-form";
import { SelectSpecialistsForm } from "@/components/team/select-specialists-form";
import { TeamForm } from "@/components/team/team-form";
import { db } from "@/lib/db";
import { ASSIGNMENT_STATUS_LABELS, CASE_REVIEW_FEE_CENTS, type CaseStatus, REFUNDABLE_CASE_STATUSES } from "@/lib/domain/cases";
import { invoiceTotalCents } from "@/lib/domain/payments";
import { modalityName } from "@/lib/files/dicom";
import { formatDateShort, formatDateTime, formatMoney, plural } from "@/lib/format";
import { isTestMode } from "@/lib/payments";
import { listCaseOpinions } from "@/lib/queries/cases";
import { MAX_FINAL_REPORT_LENGTH } from "@/lib/services/case-workflow";
import { getTeamItem, listExperts } from "@/lib/services/team";
import { ACCESS_LABELS, listAccessLog, logAccess } from "@/lib/services/access";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "Case" };
export const dynamic = "force-dynamic";

const card = "flex flex-col gap-[14px] rounded-[12px] border border-line bg-white p-[24px]";
const h2 = "text-[17px] leading-[24px] font-semibold text-ink";
const input = "h-[40px] rounded-[8px] border border-line bg-white px-[12px] text-[14px] text-ink";
const note = "text-[13px] leading-[20px] text-body";

const OPEN: readonly CaseStatus[] = ["pending_payment", "paid", "preparing_review", "under_review"];
const REPORTABLE: readonly CaseStatus[] = ["preparing_review", "under_review", "report_preparation"];

const EVENT_LABELS: Record<string, string> = {
  "request.submitted": "Request sent by the patient",
  "request.case_created": "Specialists chosen",
  "request.cancelled": "Request cancelled",
  "case.created": "Case created, waiting for payment",
  "case.paid": "Paid",
  "case.preparing_review": "Preparing review",
  "case.under_review": "Review started",
  "case.report_preparation": "All opinions in: report preparation",
  "case.completed": "Final report delivered",
  "case.cancelled": "Case cancelled",
  "case.refunded": "Case cancelled and refunded",
  "assignment.added": "Specialist added",
  "assignment.reviewing": "Specialist started reviewing",
  "assignment.submitted": "Opinion submitted",
  "assignment.declined": "Specialist declined",
};

export default async function TeamItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff(["admin", "case_manager"]);
  const item = await getTeamItem(db, id);
  if (!item) notFound();
  await logAccess(db, staff, { action: "case.view", requestId: id });
  const recentAccess = await listAccessLog(db, { requestId: id, limit: 8 });
  const patient = item.profile ? `${item.profile.firstName} ${item.profile.lastName}` : "Unknown patient";
  const caseStatus = item.case?.status ?? null;
  const choosing = item.requestStatus === "submitted";
  const open = caseStatus !== null && OPEN.includes(caseStatus);
  const [experts, opinions] = await Promise.all([
    choosing || open ? listExperts(db) : Promise.resolve([]),
    item.case ? listCaseOpinions(db, id) : Promise.resolve([]),
  ]);
  const onCase = new Set(item.specialists.map((s) => s.expert.id));
  const addable = experts.filter((e) => !onCase.has(e.id));
  const paidAmount = item.payment ? formatMoney(item.payment.amountCents, item.payment.currency) : null;
  const devTools = process.env.NODE_ENV !== "production" && isTestMode();

  return (
    <>
      <Link href="/team" className="flex items-center gap-[6px] self-start text-[13px] leading-[20px] text-body hover:text-ink">
        <ChevronLeft size={16} strokeWidth={1.75} /> All requests and cases
      </Link>
      <div className="flex flex-wrap items-center gap-[14px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Case #{item.number}</h1>
        <CaseStatusBadge status={item.status} />
      </div>
      <p className="-mt-[16px] text-[14px] leading-[20px] text-body">
        {patient}
        {item.profile?.dateOfBirth && ` · born ${formatDateShort(item.profile.dateOfBirth)}`}
        {item.submittedAt && ` · sent ${formatDateTime(item.submittedAt)}`}
      </p>

      <div className="flex flex-col gap-[24px] lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-[24px] lg:flex-1">
          {choosing && (
            <section className={card}>
              <h2 className={h2}>Choose specialists</h2>
              <p className={note}>This creates the case, issues the invoice and notifies the patient by SMS and in the portal.</p>
              <SelectSpecialistsForm caseId={item.id} experts={experts} defaultFee={(CASE_REVIEW_FEE_CENTS / 100).toFixed(2)} />
              <details className="mt-[8px] rounded-[10px] bg-subtle p-[16px]">
                <summary className="cursor-pointer text-[14px] leading-[20px] font-medium text-action">Add a specialist to the list</summary>
                <div className="pt-[14px]">
                  <AddExpertForm returnTo={`/team/requests/${item.id}`} />
                </div>
              </details>
            </section>
          )}

          {item.case && (
            <>
              <NextStep
                id={item.id}
                status={item.case.status}
                progress={item.progress}
                invoice={item.invoice ? `${item.invoice.number} · ${formatMoney(invoiceTotalCents(item.invoice), item.invoice.currency)}` : null}
                devTools={devTools}
              />

              <section className={card}>
                <h2 className={h2}>
                  Specialists · {item.progress.submitted} of {plural(item.progress.total, "opinion")} in
                </h2>
                <ul className="flex flex-col divide-y divide-line rounded-[10px] border border-line">
                  {item.specialists.map((s) => (
                    <li key={s.id} className="flex flex-col gap-[10px] p-[14px]">
                      <div className="flex flex-wrap items-center gap-[10px]">
                        <div className="flex min-w-0 flex-1 flex-col">
                          <p className="text-[15px] leading-[22px] font-medium text-ink">
                            {s.expert.name} <span className="font-normal text-body">· {s.label}</span>
                          </p>
                          <p className="text-[12px] leading-[18px] text-muted">
                            {s.kind === "radiology" ? "Radiology report" : "Clinical report"}
                            {s.submittedAt && ` · submitted ${formatDateTime(s.submittedAt)}`}
                          </p>
                        </div>
                        <span
                          className={`rounded-[5px] px-[8px] py-[2px] text-[12px] leading-[18px] font-medium ${
                            s.status === "submitted" ? "bg-success-surface text-action" : s.status === "declined" ? "bg-subtle text-muted" : "bg-teal-surface text-teal"
                          }`}
                        >
                          {ASSIGNMENT_STATUS_LABELS[s.status]}
                        </span>
                      </div>
                      {open && (s.status === "assigned" || s.status === "reviewing") && (
                        <details>
                          <summary className="cursor-pointer text-[13px] leading-[20px] text-danger">Can&apos;t take part…</summary>
                          <TeamForm action={declineAssignmentAction.bind(null, item.id, s.id)} buttons={[{ label: "Mark as declined", variant: "danger" }]} className="pt-[10px]">
                            <input name="reason" placeholder="Reason (for the team)" aria-label="Reason" required className={input} />
                          </TeamForm>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
                {open && (
                  <details className="rounded-[10px] bg-subtle p-[16px]">
                    <summary className="cursor-pointer text-[14px] leading-[20px] font-medium text-action">Add a specialist to this case</summary>
                    {addable.length === 0 ? (
                      <p className={`${note} pt-[10px]`}>Everyone on the list is already on this case. Add new specialists on a new request&apos;s page.</p>
                    ) : (
                      <TeamForm action={addAssignmentAction.bind(null, item.id)} buttons={[{ label: "Add to case", variant: "secondary" }]} className="pt-[14px]" success="Specialist added." resetOnSuccess>
                        <AddToCaseFields experts={addable} />
                      </TeamForm>
                    )}
                  </details>
                )}
              </section>

              {(REPORTABLE.includes(item.case.status) || item.case.status === "completed") && (
                <section className={card}>
                  <h2 className={h2}>Final report</h2>
                  {item.case.status === "completed" ? (
                    <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{item.case.finalReport ?? "No final report (case completed before final reports)."}</p>
                  ) : (
                    <>
                      <p className={note}>
                        Consolidate the specialists&apos; opinions for the patient. Save drafts at any time; delivering it completes the case and is possible once all opinions are in.
                      </p>
                      <TeamForm
                        action={saveFinalReportAction.bind(null, item.id)}
                        success="Saved."
                        buttons={[
                          { label: "Save draft", variant: "secondary", intent: "save" },
                          { label: "Deliver to the patient", intent: "publish", pendingLabel: "Delivering…", disabled: item.case.status !== "report_preparation" },
                        ]}
                      >
                        <textarea
                          name="report"
                          aria-label="Final report"
                          defaultValue={item.case.finalReport ?? ""}
                          rows={10}
                          maxLength={MAX_FINAL_REPORT_LENGTH}
                          className="rounded-[8px] border border-line bg-white p-[12px] text-[15px] leading-[22px] text-ink"
                        />
                      </TeamForm>
                    </>
                  )}
                </section>
              )}

              {opinions.length > 0 && (
                <section className={card}>
                  <h2 className={h2}>Opinions</h2>
                  {opinions.map((o) => (
                    <article key={o.id} className="flex flex-col gap-[6px] rounded-[10px] bg-subtle p-[16px]">
                      <p className="text-[13px] leading-[20px] font-medium text-action">
                        {o.label} · {o.expert.name}
                      </p>
                      <p className="text-[14px] leading-[21px] whitespace-pre-wrap text-ink">{o.summary}</p>
                      {o.notes && <p className="text-[13px] leading-[20px] whitespace-pre-wrap text-body">{o.notes}</p>}
                      {o.images.length > 0 && (
                        <ul className="mt-[6px] grid grid-cols-2 gap-[10px] sm:grid-cols-3">
                          {o.images.map((image) => (
                            <li key={image.id} className="flex flex-col gap-[4px]">
                              <a href={`/api/staff/opinion-images/${image.id}`} target="_blank" rel="noreferrer">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={`/api/staff/opinion-images/${image.id}`} alt={image.title} className="aspect-square w-full rounded-[6px] bg-ink object-contain" />
                              </a>
                              <span className="text-[12px] leading-[17px] text-ink">{image.title}</span>
                              {image.findings && <span className="text-[12px] leading-[17px] text-body">{image.findings}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </section>
              )}

              {item.expertQuestions.length > 0 && (
                <section className={card}>
                  <h2 className={h2}>Questions to the patient</h2>
                  {item.expertQuestions.map(({ question, expertName }) => (
                    <div key={question.id} className="flex flex-col gap-[4px] text-[14px] leading-[21px]">
                      <p className="text-ink">
                        <span className="font-medium">{expertName}:</span> {question.question}
                      </p>
                      <p className={question.answer ? "text-body" : "text-muted"}>{question.answer ? `Patient: ${question.answer}` : "Not answered yet"}</p>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}

          <section className={card}>
            <h2 className={h2}>Reason for second opinion</h2>
            <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-ink">{item.reason}</p>
          </section>
          <section className={card}>
            <h2 className={h2}>Patient&apos;s questions</h2>
            {item.questions.length === 0 ? (
              <p className={note}>No questions.</p>
            ) : (
              <ol className="flex list-decimal flex-col gap-[8px] pl-[20px] text-[15px] leading-[22px] text-ink">
                {item.questions.map((q) => (
                  <li key={q.id}>{q.text}</li>
                ))}
              </ol>
            )}
          </section>

          {(choosing || caseStatus === "pending_payment" || (caseStatus && (REFUNDABLE_CASE_STATUSES as readonly string[]).includes(caseStatus))) && (
            <section className={`${card} border-[#f1c9c4]`}>
              <h2 className={h2}>{choosing ? "Cancel this request" : caseStatus === "pending_payment" ? "Cancel this case" : "Cancel and refund"}</h2>
              <p className={note}>
                {choosing
                  ? "The patient is told why. Nothing has been charged."
                  : caseStatus === "pending_payment"
                    ? "The invoice is cancelled and the patient is told why. Nothing has been charged."
                    : `The patient's payment of ${paidAmount ?? "the case fee"} is refunded in full and they are told why. This can't be undone.`}
              </p>
              <TeamForm
                action={cancelAction.bind(null, item.id)}
                buttons={[{ label: choosing || caseStatus === "pending_payment" ? "Cancel" : `Cancel and refund ${paidAmount ?? ""}`.trim(), variant: "danger", pendingLabel: "Cancelling…" }]}
              >
                <input type="hidden" name="target" value={choosing ? "request" : "case"} />
                <textarea name="reason" required rows={2} maxLength={500} aria-label="Reason, shown to the patient" placeholder="Reason, shown to the patient" className="rounded-[8px] border border-line bg-white p-[10px] text-[14px] text-ink" />
              </TeamForm>
            </section>
          )}
        </div>

        <aside className="flex w-full flex-col gap-[24px] lg:w-[360px] lg:shrink-0">
          <section className={card}>
            <h2 className={h2}>Progress</h2>
            <CaseProgressCard status={item.status} events={item.events} />
          </section>
          {(item.cancelReason || item.case?.cancelReason) && (
            <section className={card}>
              <h2 className={h2}>Cancellation</h2>
              <p className={note}>{item.case?.cancelReason ?? item.cancelReason}</p>
            </section>
          )}
          {item.invoice && (
            <section className={card}>
              <h2 className={h2}>Payment</h2>
              <p className={note}>
                {item.invoice.number} · {formatMoney(invoiceTotalCents(item.invoice), item.invoice.currency)} ·{" "}
                {{ open: "waiting for payment", paid: "paid", void: "cancelled", refunded: "refunded" }[item.invoice.status]}
              </p>
              {item.payment && (
                <p className="text-[12px] leading-[18px] text-muted">
                  {item.payment.cardBrand ? `${item.payment.cardBrand.charAt(0).toUpperCase()}${item.payment.cardBrand.slice(1)} ending in ${item.payment.cardLast4}` : item.payment.method} · {formatDateTime(item.payment.createdAt)}
                  {item.payment.refundedAt && ` · refunded ${formatDateTime(item.payment.refundedAt)}`}
                </p>
              )}
            </section>
          )}
          <section className={card}>
            <h2 className={h2}>History</h2>
            <ol className="flex flex-col gap-[10px]">
              {[...item.events].reverse().map((e) => (
                <li key={e.id} className="flex flex-col text-[13px] leading-[19px]">
                  <span className="text-ink">
                    {EVENT_LABELS[e.type] ?? e.type}
                    {e.note && <span className="text-body"> · {e.note}</span>}
                  </span>
                  <span className="text-[12px] leading-[18px] text-muted">
                    {formatDateTime(e.createdAt)} · {e.actor}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className={card}>
            <div className="flex items-center justify-between gap-[8px]">
              <h2 className={h2}>Recent access</h2>
              {staff.role === "admin" && (
                <Link href={`/team/access-log?case=${item.number}`} className="text-[13px] text-action hover:underline">
                  All
                </Link>
              )}
            </div>
            <ul className="flex flex-col gap-[8px]">
              {recentAccess.map((a) => (
                <li key={a.id} className="flex flex-col text-[12px] leading-[18px]">
                  <span className="text-ink">
                    {a.userName} <span className="text-muted">({a.role.replace("_", " ")})</span> · {ACCESS_LABELS[a.action] ?? a.action}
                  </span>
                  <span className="text-muted">{formatDateTime(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={card}>
            <h2 className={h2}>Scans</h2>
            {item.scans.length === 0 ? (
              <p className={note}>No scans.</p>
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {item.scans.map((s) => (
                  <li key={s.id}>
                    <Link href={`/team/requests/${item.id}/viewer?scan=${s.id}`} className="flex items-center gap-[12px] rounded-[8px] border border-line p-[8px] hover:bg-subtle">
                      {s.thumbnailKey ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/staff/requests/${item.id}/scans/${s.id}/thumbnail`} alt="" className="size-[48px] shrink-0 rounded-[4px] bg-ink object-cover" />
                      ) : (
                        <span className="size-[48px] shrink-0 rounded-[4px] bg-[#d9d9d9]" />
                      )}
                      <span className="flex min-w-0 flex-col text-[13px] leading-[19px]">
                        <span className="font-medium text-ink">
                          {modalityName(s.modality)} · {s.seriesDescription ?? s.description ?? `Series ${s.seriesNumber ?? ""}`}
                        </span>
                        <span className="text-body">
                          {plural(s.fileCount, "image")}
                          {s.studyDate && ` · ${formatDateShort(s.studyDate)}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={card}>
            <h2 className={h2}>Reports</h2>
            {item.reports.length === 0 ? (
              <p className={note}>No reports.</p>
            ) : (
              <ul className="flex flex-col gap-[12px]">
                {item.reports.map((r) => (
                  <li key={r.id} className="flex flex-col text-[13px] leading-[20px]">
                    <a href={`/api/staff/requests/${item.id}/records/${r.id}`} target="_blank" rel="noreferrer" className="font-medium text-action hover:underline">
                      {r.title}
                    </a>
                    {r.documentDate && <span className="text-body">{formatDateShort(r.documentDate)}</span>}
                    {r.summary && <span className="text-body">{r.summary}</span>}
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

/** What the team should do next with a case. */
function NextStep({
  id,
  status,
  progress,
  invoice,
  devTools,
}: {
  id: string;
  status: CaseStatus;
  progress: { submitted: number; total: number };
  invoice: string | null;
  devTools: boolean;
}) {
  const body = (title: string, text: string, action?: React.ReactNode) => (
    <section className="flex flex-col gap-[12px] rounded-[12px] border border-teal/30 bg-teal-surface p-[24px]">
      <h2 className={h2}>{title}</h2>
      <p className={note}>{text}</p>
      {action}
    </section>
  );
  switch (status) {
    case "pending_payment":
      return body("Waiting for the patient to pay", `Invoice ${invoice ?? ""}. The case moves on by itself once it's paid.`);
    case "paid":
    case "preparing_review":
      return body(
        "Next: start the review",
        "Prepare the records and check the specialists. Starting the review tells the patient their specialists have started.",
        <TeamForm action={startReviewAction.bind(null, id)} buttons={[{ label: "Start review", pendingLabel: "Starting…" }]} />,
      );
    case "under_review":
      return body(
        "Under review",
        `${progress.submitted} of ${plural(progress.total, "opinion")} in. When every specialist taking part has submitted, the case moves to report preparation by itself.`,
        devTools ? (
          <TeamForm
            action={createExampleOpinionsAction.bind(null, id)}
            buttons={[{ label: "Write example opinions (development)", variant: "secondary", pendingLabel: "Writing…" }]}
          />
        ) : undefined,
      );
    case "report_preparation":
      return body("Next: deliver the final report", "All opinions are in. Write the final report below and deliver it to complete the case.");
    case "completed":
      return body("Completed", "The final report and the specialists' opinions have been delivered to the patient.");
    default:
      return null;
  }
}

function AddToCaseFields({ experts }: { experts: { id: string; name: string; specialty: string }[] }) {
  return (
    <div className="flex flex-wrap gap-[10px]">
      <select name="expert" aria-label="Specialist" required className={`${input} min-w-[220px]`}>
        {experts.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} · {e.specialty}
          </option>
        ))}
      </select>
      <input name="label" placeholder="Role shown to the patient" aria-label="Role shown to the patient" required maxLength={60} className={`${input} w-[220px]`} />
      <select name="kind" aria-label="Report type" className={`${input} w-[180px]`} defaultValue="clinical">
        <option value="clinical">Clinical</option>
        <option value="radiology">Radiology (images)</option>
      </select>
    </div>
  );
}
