"use client";

import { Activity, CreditCard, LayoutDashboard, LockKeyhole, LogOut, MessagesSquare, Share2, Stethoscope, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/actions";

const ITEMS = [
  { href: "/portal", label: "Cases", icon: LayoutDashboard, exact: true },
  { href: "/portal/records", label: "Medical Records", icon: Stethoscope },
  { href: "/portal/sharing", label: "Sharing", icon: Share2 },
  { href: "/portal/second-opinions", label: "Second Opinions", icon: MessagesSquare },
  { href: "/portal/payments", label: "Payments", icon: CreditCard },
  { href: "/portal/activity", label: "Activity", icon: Activity },
  { href: "/portal/profile", label: "Profile", icon: UserRound },
];

export function Sidebar({ unread = 0 }: { unread?: number }) {
  const pathname = usePathname();

  return (
    <aside className="flex shrink-0 flex-col border-line bg-white px-[16px] pt-[20px] pb-[16px] max-lg:border-b lg:sticky lg:top-0 lg:h-screen lg:w-[256px] lg:border-r lg:px-[24px] lg:pt-[40px] lg:pb-[28px]">
      <Link href="/portal" className="flex flex-col gap-[7px] pl-[16px]">
        <span className="text-[27px] leading-[34px] font-extralight tracking-[-1.1px] text-action">CrossDx</span>
        <span className="text-[12px] leading-[18px] text-muted">Patient portal</span>
      </Link>

      <nav aria-label="Patient portal" className="flex gap-[8px] overflow-x-auto pt-[16px] lg:flex-col lg:overflow-visible lg:pt-[43px]">
        {ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-[52px] shrink-0 items-center gap-[14px] rounded-[8px] px-[16px] text-[15px] leading-[22px] ${
                active ? "bg-selected font-semibold text-action" : "bg-white text-body hover:bg-subtle"
              }`}
            >
              <Icon size={20} strokeWidth={1.75} className="shrink-0" />
              <span className="flex-1 whitespace-nowrap">{label}</span>
              {href === "/portal" && unread > 0 && (
                <span className="flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#926b27] px-[6px] text-[11px] leading-[16px] font-semibold text-white">
                  <span className="sr-only">Unread notifications: </span>
                  {unread}
                </span>
              )}
              {active && <span className="size-[5px] shrink-0 rounded-full bg-action max-lg:hidden" />}
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <div className="flex flex-col gap-[20px] max-lg:hidden">
        <span className="h-px w-full bg-line" />
        <div className="flex items-center justify-between pl-[16px]">
          <p className="flex items-center gap-[9px] text-[12px] leading-[18px] text-[#87908c]">
            <LockKeyhole size={14} strokeWidth={1.75} />
            Private &amp; secure
          </p>
          <form action={signOutAction}>
            <button type="submit" className="flex items-center gap-[6px] rounded-[6px] px-[6px] py-[2px] text-[12px] leading-[18px] text-muted hover:bg-subtle hover:text-ink">
              <LogOut size={14} strokeWidth={1.75} />
              Log out
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
