import { FileText, FlaskConical, Folder, Pill, Scan, Stethoscope, type LucideProps } from "lucide-react";
import type { RecordCategory } from "@/lib/domain/records";

const ICONS: Record<RecordCategory, React.ComponentType<LucideProps>> = {
  laboratory: FlaskConical,
  imaging: Scan,
  prescription: Pill,
  report: FileText,
  consultation: Stethoscope,
  other: Folder,
};

export function CategoryIcon({ category, ...props }: { category: RecordCategory } & LucideProps) {
  const Icon = ICONS[category];
  return <Icon strokeWidth={1.75} {...props} />;
}
