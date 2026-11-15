import { ArrowRight, Building2 } from "lucide-react";
import Link from "next/link";
import { CATEGORY_LABELS } from "@/lib/domain/records";
import { fileTypeLabel, formatDateShort, formatFileSize } from "@/lib/format";
import type { MedicalRecordRow } from "@/lib/queries/records";
import { CategoryIcon } from "./category-icon";

export function RecordCard({ record }: { record: MedicalRecordRow }) {
  return (
    <Link
      href={`/portal/records/${record.id}`}
      className="flex flex-col gap-[22px] rounded-[12px] border border-line bg-white p-[24px] transition-colors hover:border-[#c9d5ce]"
    >
      <div className="flex items-start gap-[14px]">
        <span className="flex size-[44px] shrink-0 items-center justify-center rounded-[8px] bg-icon-surface text-action">
          <CategoryIcon category={record.category} size={22} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
          <p className="truncate text-[16px] leading-[22px] font-semibold text-ink">{record.title}</p>
          <p className="text-[13px] leading-[20px] text-muted">{CATEGORY_LABELS[record.category].record}</p>
        </div>
        <p className="shrink-0 text-[12px] leading-[22px] text-muted">{formatDateShort(record.documentDate)}</p>
      </div>
      <p className="flex items-center gap-[8px] text-[13px] leading-[20px] text-body">
        <Building2 size={15} strokeWidth={1.75} className="shrink-0" />
        <span className="truncate">{record.facility ?? "Facility not added"}</span>
      </p>
      <div className="flex items-center justify-between border-t border-line pt-[16px]">
        <p className="text-[12px] leading-[20px] text-muted">
          {fileTypeLabel(record.mimeType)} · {formatFileSize(record.sizeBytes)}
        </p>
        <span className="flex items-center gap-[8px] text-[13px] leading-[20px] font-medium text-action">
          View
          <ArrowRight size={16} strokeWidth={1.75} />
        </span>
      </div>
    </Link>
  );
}
