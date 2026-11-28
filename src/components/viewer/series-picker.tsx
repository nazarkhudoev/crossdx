import Link from "next/link";
import { modalityName } from "@/lib/files/dicom";
import { plural } from "@/lib/format";

type Scan = { id: string; modality: string | null; seriesDescription: string | null; description: string | null; seriesNumber: number | null; fileCount: number };

export function seriesTitle(s: Scan) {
  return `${modalityName(s.modality)} · ${s.seriesDescription ?? s.description ?? `Series ${s.seriesNumber ?? ""}`}`;
}

/** The request's series as links; the open one is marked. */
export function SeriesPicker({ scans, selectedId, href }: { scans: Scan[]; selectedId: string; href: (scanId: string) => string }) {
  return (
    <nav aria-label="Series" className="flex flex-wrap gap-[8px]">
      {scans.map((s) => (
        <Link
          key={s.id}
          href={href(s.id)}
          aria-current={s.id === selectedId ? "page" : undefined}
          className={`rounded-[8px] border px-[12px] py-[6px] text-[13px] leading-[20px] ${
            s.id === selectedId ? "border-action bg-selected font-medium text-action" : "border-line bg-white text-body hover:bg-subtle"
          }`}
        >
          {seriesTitle(s)} <span className="text-muted">({plural(s.fileCount, "image")})</span>
        </Link>
      ))}
    </nav>
  );
}
