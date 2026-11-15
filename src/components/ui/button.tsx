import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "danger";
type Size = "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-[8px] rounded-[8px] border text-[13px] leading-[20px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed";

const variants: Record<Variant, string> = {
  primary:
    "border-action bg-action text-white hover:bg-action-hover hover:border-action-hover disabled:border-line disabled:bg-subtle disabled:text-teal-heading",
  secondary: "border-line bg-white text-action hover:bg-subtle disabled:text-muted",
  danger: "border-danger-line bg-danger-surface text-danger hover:bg-[#fbe6e3] disabled:opacity-60",
};

const sizes: Record<Size, string> = {
  md: "h-[40px] px-[14px]",
  lg: "h-[44px] px-[16px]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button {...props} className={buttonClass(variant, size, className)} />;
}

type LinkButtonProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function LinkButton({ variant, size, className, ...props }: LinkButtonProps) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}
