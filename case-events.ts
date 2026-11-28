import {
  Building2, Calendar, CalendarDays, ChevronDown, ChevronRight, Files, FileText, Info, Layers, LogOut, Sparkles, Tag, UserRound, Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteRecordAction, signOutAction } from "@/app/actions";
import { ConfirmButton } from "@/components/portal/confirm-button";
import { RecordEditForm } from "@/components/portal/record-edit-form";
import { RecordViewer } from "@/components/portal/record-viewer";
import { BackButton } from "@/components/ui/back-button";
import { LinkButton } from "@/components/ui/button";
import { db } from "@/lib/db";
import { STATUS_LABELS } from "@/lib/domain/cases";
import { CATEGORY_LABELS } from "@/lib/domain/records";
import { fileTypeLabel, formatDateLong, formatFileSize, initials, plural } from "@/lib/format";
import { getRecordForPatient } from "@/lib/queries/records";
import { listCasesForRecord } from "@/lib/queries/cases";
import { listSharesForRecord } from "@/lib/queries/shares";
import { requirePatient } from "@/lib/session";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; edit?: string }> };

export const metadata: Metadata = { title: "Medical record" };

export default async function RecordPage({ params, searchParams }: Props) {
  const { user, profile } = await requirePatient();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const record = await getRecordForPatient(db, user.id, id);
  if (!record) notFound();

  const [shares, usedIn] = await Promise.all([listSharesForRecord(db, user.id, record.id), listCasesForRecord(db, user.id, record.id)]);
  const tab = query.tab === "insights" ? "insights" : "info";
  const editing = query.edit === "1";
  const base = `/portal/records/${record.id}`;
  const fileUrl = `/api/records/${record.id}/file`;
  const categoryLabel = CATEGORY_LABELS[record.category].record;

  const info = [
    { icon: CalendarDays, label: "Document date", value: formatDateLong(record.documentDate) },
    { icon: Building2, label: "Facility", value: record.facility ?? "Not added" },
    { icon: UserRound, label: "Doctor", value: record.doctor ?? "Not added" },
    { icon: Tag, label: "Category", badge: categoryLabel },
    { icon: FileText, label: "File size", value: formatFileSize(record.sizeBytes) },
    { icon: Files, label: "Pages", value: record.pageCount ? String(record.pageCount) : "Unknown" },
  ];

  const tabClass = (active: boolean) =>
    `relative flex h-[49px] w-[88px] items-center justify-center text-[14px] leading-[20px] ${
      active ? "font-semibold text-[#27272a]" : "text-[#71717a] hover:text-[#27272a]"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex h-[80px] shrink-0 items-center justify-between border-b border-line-strong px-[20px] lg:px-[48px]">
        <Link href="/portal" className="flex items-center gap-[20px]">
          <span className="text-[25px] font-bold tracking-[-0.8px] text-action">CrossDx</span>
          <span className="h-[24px] w-px bg-line-strong max-sm:hidden" />
          <span className="text-[14px] text-muted max-sm:hidden">Patient Portal</span>
        </Link>
        <details className="relative">
          <summary className="flex list-none items-center gap-[12px] rounded-[8px] px-[6px] py-[4px] hover:bg-subtle [&::-webkit-details-marker]:hidden">
            <span className="flex size-[40px] items-center justify-center rounded-full bg-badge text-[13px] font-medium text-action">
              {initials(profile.firstName, profile.lastName)}
            </span>
            <span className="text-[14px] font-medium text-ink max-sm:hidden">
              {profile.firstName} {profile.lastName.charAt(0)}.
            </span>
            <ChevronDown size={16} strokeWidth={1.75} className="text-ink" />
          </summary>
          <div className="absolute right-0 z-10 mt-[6px] flex w-[180px] flex-col rounded-[8px] border border-line bg-white p-[4px] shadow-onboarding">
            <Link href="/portal/profile" className="flex items-center gap-[8px] rounded-[6px] px-[10px] py-[8px] text-[13px] text-ink hover:bg-subtle">
              <UserRound size={16} strokeWidth={1.75} />
              Profile
            </Link>
            <form action={signOutAction}>
              <button type="submit" className="flex w-full items-center gap-[8px] rounded-[6px] px-[10px] py-[8px] text-[13px] text-ink hover:bg-subtle">
                <LogOut size={16} strokeWidth={1.75} />
                Log out
              </button>
            </form>
          </div>
        </details>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-[32px] px-[20px] pt-[32px] pb-[48px] lg:px-[48px]">
        <div className="flex flex-col gap-[28px]">
          <nav aria-label="Breadcrumb" className="flex items-center gap-[10px] text-[13px]">
            <Link href="/portal/records" className="font-medium text-action hover:underline">
              Medical Records
            </Link>
            <ChevronRight size={14} strokeWidth={1.75} className="text-muted" />
            <span aria-current="page" className="truncate text-muted">
              {record.title}
            </span>
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-[16px]">
            <div className="flex min-w-0 items-start gap-[16px]">
              <BackButton href="/portal/records" label="Back to medical records" />
              <div className="flex min-w-0 flex-col gap-[12px]">
                <div className="flex min-w-0 items-center gap-[10px]">
                  <FileText size={24} strokeWidth={1.75} className="shrink-0 text-action" />
                  <h1 className="truncate text-[26px] leading-[38px] font-semibold tracking-[-0.8px] text-ink sm:text-[32px]">{record.title}</h1>
                </div>
                <div className="flex flex-wrap items-center gap-[20px]">
                  <span className="bg-badge px-[10px] py-[5px] text-[12px] font-medium text-action">{categoryLabel}</span>
                  <span className="flex items-center gap-[8px] text-[14px] text-muted">
                    <Calendar size={16} strokeWidth={1.75} />
                    {formatDateLong(record.documentDate)}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-start gap-[10px]">
              <LinkButton href={`${base}?edit=1`} variant="secondary" className="!text-ink">
                Edit
              </LinkButton>
              <ConfirmButton
                action={deleteRecordAction.bind(null, record.id)}
                label="Delete"
                confirmLabel="Delete record"
                pendingLabel="Deleting…"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start gap-[24px] xl:flex-row">
          <section aria-label="Document preview" className="flex w-full min-w-0 flex-col overflow-hidden rounded-[12px] border border-line-strong xl:flex-1">
            <div className="flex h-[80px] items-center justify-between gap-[12px] bg-white px-[24px]">
              <div className="flex min-w-0 items-center gap-[12px]">
                <FileText size={24} strokeWidth={1.75} className="shrink-0 text-action" />
                <div className="flex min-w-0 flex-col gap-[5px]">
                  <p className="truncate text-[14px] font-semibold text-ink">{record.originalFilename}</p>
                  <p className="text-[12px] text-muted">
                    {fileTypeLabel(record.mimeType)} · {formatFileSize(record.sizeBytes)}
                  </p>
                </div>
              </div>
              <a
                href={`${fileUrl}?download`}
                className="flex h-[40px] shrink-0 items-center justify-center rounded-[8px] border border-action bg-action px-[14px] text-[13px] font-medium text-white hover:bg-action-hover"
              >
                Download
              </a>
            </div>
            <RecordViewer fileUrl={fileUrl} mimeType={record.mimeType} title={record.title} pageCount={record.pageCount} />
          </section>

          <aside className="flex w-full flex-col gap-[20px] xl:w-[504px] xl:shrink-0">
            {editing && (
              <RecordEditForm
                recordId={record.id}
                values={{
                  title: record.title,
                  category: record.category,
                  documentDate: record.documentDate,
                  facility: record.facility ?? "",
                  doctor: record.doctor ?? "",
                }}
              />
            )}

            <nav aria-label="Record details" className="flex gap-[16px] border-b border-[#e4e4e7]">
              <Link href={base} aria-current={tab === "info" ? "true" : undefined} className={tabClass(tab === "info")} scroll={false}>
                Info
                {tab === "info" && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#27272a]" />}
              </Link>
              <Link href={`${base}?tab=insights`} aria-current={tab === "insights" ? "true" : undefined} className={tabClass(tab === "insights")} scroll={false}>
                Insights
                {tab === "insights" && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#27272a]" />}
              </Link>
            </nav>

            {tab === "insights" ? (
              <div className="flex flex-col gap-[14px] rounded-[12px] border border-line-strong bg-white p-[24px]">
                <h2 className="flex items-center gap-[10px] text-[16px] font-semibold text-ink">
                  <Sparkles size={20} strokeWidth={1.75} />
                  AI Insights
                </h2>
                <p className="text-[13px] leading-[20px] text-body">
                  Summaries and plain-language explanations of your documents are not available yet.
                </p>
                <div className="flex flex-col gap-[6px] rounded-[8px] bg-badge px-[14px] py-[12px]">
                  <p className="text-[13px] font-semibold text-action">Important</p>
                  <p className="text-[12px] leading-[18px] text-muted">
                    When this arrives it will describe the uploaded report only. It will not be a diagnosis or a
                    substitute for medical advice.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-[18px] rounded-[12px] border border-line-strong bg-white p-[24px]">
                  <h2 className="flex items-center gap-[10px] text-[16px] font-semibold text-ink">
                    <Info size={20} strokeWidth={1.75} />
                    Record Information
                  </h2>
                  <dl className="flex flex-col">
                    {info.map(({ icon: Icon, label, value, badge }, index) => (
                      <div key={label} className={`flex min-h-[48px] items-center gap-[12px] ${index > 0 ? "border-t border-[#eff2ef]" : ""}`}>
                        <dt className="flex shrink-0 items-center gap-[10px] text-[13px] text-muted">
                          <Icon size={17} strokeWidth={1.75} />
                          {label}
                        </dt>
                        <dd className="min-w-0 flex-1 text-[13px] break-words text-ink">
                          {badge ? <span className="bg-badge px-[9px] py-[5px] text-[12px] font-medium text-action">{badge}</span> : value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {record.notes && (
                    <div className="flex flex-col gap-[6px] border-t border-[#eff2ef] pt-[14px]">
                      <p className="text-[13px] text-muted">Notes for your care team</p>
                      <p className="text-[13px] leading-[20px] whitespace-pre-wrap text-ink">{record.notes}</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-[22px] rounded-[12px] border border-line-strong bg-white p-[24px]">
                  <h2 className="flex items-center gap-[10px] text-[16px] font-semibold text-ink">
                    <Layers size={20} strokeWidth={1.75} />
                    Used in
                  </h2>
                  {usedIn.length === 0 ? (
                    <p className="text-[13px] leading-[20px] text-body">This record is not part of a second opinion request.</p>
                  ) : (
                    <ul className="flex flex-col gap-[14px]">
                      {usedIn.map((c) => (
                        <li key={c.id}>
                          <Link href={c.status === "draft" ? "/portal" : `/portal/cases/${c.id}`} className="flex items-center gap-[14px] rounded-[8px] hover:bg-subtle/60">
                            <span className="flex h-[40px] w-[38px] shrink-0 items-center justify-center rounded-[8px] bg-badge text-action">
                              <Layers size={20} strokeWidth={1.75} />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-[8px]">
                              <span className="text-[14px] font-semibold text-action">Second Opinion · Case #{c.number}</span>
                              <span className="self-start rounded-[5px] bg-badge px-[8px] py-[4px] text-[11px] font-medium text-action">
                                {STATUS_LABELS[c.status].badge}
                              </span>
                            </span>
                            <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-col gap-[22px] rounded-[12px] border border-line-strong bg-white p-[24px]">
                  <h2 className="flex items-center gap-[10px] text-[16px] font-semibold text-ink">
                    <Users size={20} strokeWidth={1.75} />
                    Shared with
                  </h2>
                  {shares.length === 0 ? (
                    <p className="text-[13px] leading-[20px] text-body">
                      Not shared with anyone.{" "}
                      <Link href="/portal/sharing/new" className="font-medium text-action hover:underline">
                        Share records
                      </Link>
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-[18px]">
                      {shares.map((share) => (
                        <li key={share.id}>
                          <Link href={`/portal/sharing/${share.id}`} className="flex items-start gap-[12px] rounded-[8px] hover:bg-subtle/60">
                            <span className="flex size-[40px] shrink-0 items-center justify-center rounded-full bg-badge text-[13px] font-medium text-action">
                              {share.recipientName.replace(/^Dr\.?\s+/i, "").split(/\s+/).map((part) => part.charAt(0)).join("").slice(0, 2).toUpperCase()}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col gap-[6px]">
                              <span className="truncate text-[14px] font-semibold text-ink">{share.recipientName}</span>
                              <span className="text-[12px] text-muted">{plural(share.recordCount, "record")} shared</span>
                              <span className="text-[12px] text-muted">Expires: {formatDateLong(share.expiresAt)}</span>
                            </span>
                            <span className="shrink-0 rounded-[5px] bg-success-surface px-[8px] py-[4px] text-[11px] font-medium text-action">Active</span>
                            <ChevronRight size={16} strokeWidth={1.75} className="mt-[3px] shrink-0 text-ink" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
