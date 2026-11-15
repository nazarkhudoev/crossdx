import { FolderPlus, Plus, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CategoryIcon } from "@/components/portal/category-icon";
import { Greeting } from "@/components/portal/greeting";
import { RecordCard } from "@/components/portal/record-card";
import { RecordFilters } from "@/components/portal/record-filters";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";
import { Button, LinkButton } from "@/components/ui/button";
import { db } from "@/lib/db";
import { CATEGORY_LABELS, isRecordCategory, isRecordSort, RECORD_CATEGORIES } from "@/lib/domain/records";
import { listRecords } from "@/lib/queries/records";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Medical Records" };

type Props = { searchParams: Promise<{ category?: string; sort?: string; q?: string }> };

export default async function RecordsPage({ searchParams }: Props) {
  const { user, profile } = await requirePatient();
  const params = await searchParams;
  const category = isRecordCategory(params.category) ? params.category : undefined;
  const sort = isRecordSort(params.sort) ? params.sort : "newest";
  const search = (params.q ?? "").slice(0, 100);

  const records = await listRecords(db, user.id, { category, sort, search });
  const filtered = Boolean(category || search);

  const chipHref = (value?: string) => {
    const next = new URLSearchParams();
    if (value) next.set("category", value);
    if (sort !== "newest") next.set("sort", sort);
    if (search) next.set("q", search);
    const qs = next.toString();
    return qs ? `/portal/records?${qs}` : "/portal/records";
  };

  const chip = (active: boolean) =>
    `flex h-[40px] shrink-0 items-center justify-center gap-[8px] rounded-[8px] border px-[14px] text-[13px] ${
      active ? "border-selected bg-selected font-semibold text-action" : "border-line bg-white text-body hover:bg-subtle"
    }`;

  return (
    <>
      <WorkspaceHeader page="Medical Records" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[32px] lg:px-[40px]">
        <div className="flex flex-col gap-[10px]">
          <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">
            <Greeting name={profile.firstName} />
          </h1>
          <p className="text-[15px] leading-[22px] text-muted">Your medical history and documents.</p>
        </div>
        <div className="flex flex-wrap justify-end gap-[12px]">
          <LinkButton href="/portal/records/upload" size="lg">
            <Plus size={16} strokeWidth={1.75} />
            Upload record
          </LinkButton>
          <Button variant="secondary" size="lg" disabled title="Receiving records directly from a lab is not available yet">
            Receive from lab
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-[36px] px-[20px] pb-[40px] lg:px-[40px]">
        <div className="flex flex-col gap-[16px]">
          <nav aria-label="Record categories" className="flex gap-[8px] overflow-x-auto pb-[2px]">
            <Link href={chipHref()} aria-current={!category ? "true" : undefined} className={chip(!category)}>
              All
            </Link>
            {RECORD_CATEGORIES.map((value) => (
              <Link key={value} href={chipHref(value)} aria-current={category === value ? "true" : undefined} className={chip(category === value)}>
                <CategoryIcon category={value} size={16} />
                {CATEGORY_LABELS[value].filter}
              </Link>
            ))}
          </nav>
          <RecordFilters sort={sort} search={search} />
        </div>

        {records.length === 0 ? (
          filtered ? (
            <EmptyState icon={<SearchX size={22} strokeWidth={1.75} />} title="No records match">
              Try a different category or search term.{" "}
              <Link href="/portal/records" className="font-medium text-action hover:underline">
                Clear filters
              </Link>
            </EmptyState>
          ) : (
            <EmptyState icon={<FolderPlus size={22} strokeWidth={1.75} />} title="Add your first medical record">
              Upload lab results, imaging reports, prescriptions or visit summaries as PDF, JPG or PNG files.{" "}
              <Link href="/portal/records/upload" className="font-medium text-action hover:underline">
                Upload a record
              </Link>
            </EmptyState>
          )
        ) : (
          <ul className="grid max-w-[1130px] grid-cols-1 gap-[20px] xl:grid-cols-2">
            {records.map((record) => (
              <li key={record.id} className="min-w-0">
                <RecordCard record={record} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
