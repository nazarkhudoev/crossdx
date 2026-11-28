import Image from "next/image";
import Link from "next/link";
import { signOutAction } from "@/app/actions";
import { STAFF_ROLE_LABELS, type StaffContext } from "@/lib/services/staff";

type NavItem = { href: string; label: string };

/** The frame of every staff page: logo, role, sections, who's signed in. */
export function StaffShell({ staff, nav, children }: { staff: StaffContext; nav: NavItem[]; children: React.ReactNode }) {
  const home = nav[0]?.href ?? "/";
  return (
    <div className="flex min-h-screen flex-col bg-subtle">
      <header className="flex min-h-[76px] shrink-0 flex-wrap items-center gap-x-[24px] gap-y-[8px] border-b border-line bg-white px-[20px] py-[12px] lg:px-[48px]">
        <Link href={home} className="flex items-center gap-[16px]">
          <Image src="/crossdx-logo.png" alt="CrossDx" width={150} height={50} />
          <span className="rounded-[5px] bg-teal-surface px-[10px] py-[3px] text-[12px] leading-[18px] font-medium text-teal">
            {STAFF_ROLE_LABELS[staff.role]}
          </span>
        </Link>
        {nav.length > 1 && (
          <nav aria-label="Sections" className="flex gap-[4px]">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-[8px] px-[12px] py-[6px] text-[14px] leading-[20px] text-body hover:bg-subtle hover:text-ink">
                {item.label}
              </Link>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-[16px]">
          <span className="hidden text-[13px] leading-[20px] text-body sm:inline">{staff.name}</span>
          <form action={signOutAction}>
            <button type="submit" className="text-[13px] leading-[20px] text-muted hover:text-ink">
              Log out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-[28px] px-[20px] pt-[40px] pb-[48px] lg:px-[48px]">{children}</main>
    </div>
  );
}
