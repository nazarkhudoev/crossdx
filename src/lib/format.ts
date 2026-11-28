const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parts(value: Date | string): { d: number; m: number; y: number } {
  if (typeof value === "string") {
    // A "YYYY-MM-DD" calendar date: keep it free of time-zone shifts.
    const [y, m, d] = value.slice(0, 10).split("-").map(Number);
    return { d: d ?? 1, m: (m ?? 1) - 1, y: y ?? 1970 };
  }
  return { d: value.getDate(), m: value.getMonth(), y: value.getFullYear() };
}

/** "01 Nov 2026" */
export function formatDateShort(value: Date | string): string {
  const { d, m, y } = parts(value);
  return `${String(d).padStart(2, "0")} ${MONTHS_SHORT[m]} ${y}`;
}

/** "1 Nov 2026" */
export function formatDateCompact(value: Date | string): string {
  const { d, m, y } = parts(value);
  return `${d} ${MONTHS_SHORT[m]} ${y}`;
}

/** "21 October 2026" */
export function formatDateLong(value: Date | string): string {
  const { d, m, y } = parts(value);
  return `${d} ${MONTHS_LONG[m]} ${y}`;
}

/** "Today, 10:42", "Yesterday, 14:15" or "1 Nov 2026, 09:05" */
export function formatDateTime(value: Date, now: Date = new Date()): string {
  const time = `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;
  const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((dayStart(now) - dayStart(value)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return `${formatDateCompact(value)}, ${time}`;
}

/** "3.4 MB", "820 KB" */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function fileTypeLabel(mimeType: string): string {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType === "image/jpeg") return "JPG";
  if (mimeType === "image/png") return "PNG";
  return "File";
}

export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function plural(count: number, one: string, many: string = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function initials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

/** 25000, "USD" -> "$250.00" */
export function formatMoney(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}
