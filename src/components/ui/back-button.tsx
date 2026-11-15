import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** The square back control used across the registration flow and record view. */
export function BackButton({ href, label = "Go back" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] border-2 border-[#adadad] bg-white text-[#1d1b20] hover:bg-subtle"
    >
      <ArrowLeft size={18} strokeWidth={2} />
    </Link>
  );
}
