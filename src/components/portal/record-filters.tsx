"use client";

import { ChevronDown, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { RecordSort } from "@/lib/domain/records";

const SORT_LABELS: Record<RecordSort, string> = {
  newest: "Sort: Newest first",
  oldest: "Sort: Oldest first",
  title: "Sort: Title A–Z",
};

/** Sort and search controls; both live in the URL so the list is shareable and survives reloads. */
export function RecordFilters({ sort, search }: { sort: RecordSort; search: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(search);
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function update(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <div className="flex flex-col gap-[16px] sm:flex-row">
      <div className="relative flex h-[44px] shrink-0 items-center rounded-[8px] border border-line bg-white focus-within:border-action">
        <select
          aria-label="Sort records"
          value={sort}
          onChange={(e) => update("sort", e.target.value === "newest" ? "" : e.target.value)}
          className="field-reset h-full w-full pr-[42px] pl-[16px] text-[13px] text-body"
        >
          {(Object.keys(SORT_LABELS) as RecordSort[]).map((value) => (
            <option key={value} value={value}>
              {SORT_LABELS[value]}
            </option>
          ))}
        </select>
        <ChevronDown size={16} strokeWidth={1.75} className="pointer-events-none absolute right-[16px] text-body" />
      </div>
      <label className="flex h-[44px] min-w-0 flex-1 items-center gap-[10px] rounded-[8px] border border-line bg-white px-[16px] focus-within:border-action">
        <Search size={18} strokeWidth={1.75} className="shrink-0 text-body" />
        <input
          type="search"
          aria-label="Search records"
          placeholder="Search records..."
          value={query}
          onChange={(e) => {
            const value = e.target.value;
            setQuery(value);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => update("q", value.trim()), 300);
          }}
          className="field-reset h-full flex-1 text-[13px] text-ink"
        />
      </label>
    </div>
  );
}
