import type { ReactNode } from "react";

/** Label, control and a single line of error text. */
export function Field({
  label,
  htmlFor,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-[8px] ${className}`}>
      <label htmlFor={htmlFor} className="text-[14px] leading-[20px] font-medium text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-[12px] leading-[18px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function inputBox(error?: string, extra = ""): string {
  return `flex h-[52px] items-center gap-[10px] rounded-[10px] border bg-white px-[16px] focus-within:border-[1.5px] focus-within:border-action ${
    error ? "border-danger" : "border-line"
  } ${extra}`;
}

export const inputText = "field-reset h-full w-full flex-1 text-[15px] leading-[22px] text-ink";

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="w-full rounded-[10px] border border-danger-line bg-danger-surface px-[14px] py-[11px] text-[13px] leading-[20px] text-danger">
      {message}
    </p>
  );
}
