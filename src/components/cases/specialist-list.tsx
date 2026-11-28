import { Stethoscope } from "lucide-react";
import { ASSIGNMENT_STATUS_LABELS, type AssignmentStatus } from "@/lib/domain/cases";

type Specialist = {
  id: string;
  label: string;
  status?: AssignmentStatus;
  expert: { name: string; specialty: string; subspecialty: string | null; position: string | null };
};

function initials(name: string) {
  return name
    .replace(/^(dr|prof)\.?\s+/i, "")
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * The specialists the CrossDx team chose for a case. With showProgress, each one's
 * progress is shown too. Specialists who declined are left out.
 */
export function SpecialistList({ specialists: all, showProgress = false }: { specialists: Specialist[]; showProgress?: boolean }) {
  const specialists = all.filter((s) => s.status !== "declined");
  if (specialists.length === 0) {
    return (
      <p className="flex items-center gap-[10px] text-[13px] leading-[20px] text-body">
        <Stethoscope size={18} strokeWidth={1.75} />
        Our team is choosing your specialists.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-[16px]">
      {specialists.map((s) => (
        <li key={s.id} className="flex items-start gap-[14px]">
          <span
            aria-hidden
            className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-teal-surface text-[14px] leading-[20px] font-semibold text-teal-heading"
          >
            {initials(s.expert.name)}
          </span>
          <div className="flex min-w-0 flex-col gap-[2px]">
            <p className="text-[12px] leading-[18px] font-medium tracking-[0.2px] text-teal uppercase">{s.label}</p>
            <p className="text-[15px] leading-[22px] font-semibold text-ink">{s.expert.name}</p>
            <p className="text-[13px] leading-[20px] text-body">
              {[s.expert.specialty, s.expert.subspecialty].filter(Boolean).join(" · ")}
            </p>
            {s.expert.position && <p className="text-[12px] leading-[18px] text-muted">{s.expert.position}</p>}
            {showProgress && s.status && (
              <p className={`mt-[4px] text-[12px] leading-[18px] font-medium ${s.status === "submitted" ? "text-action" : "text-body"}`}>
                {ASSIGNMENT_STATUS_LABELS[s.status]}
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
