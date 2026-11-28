import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: { default: "CrossDx team", template: "%s · CrossDx team" }, robots: { index: false } };

/** Pages for admins and case managers. */
export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff(["admin", "case_manager"]);
  const nav = [{ href: "/team", label: "Cases" }];
  if (staff.role === "admin") nav.push({ href: "/team/staff", label: "Staff" }, { href: "/team/access-log", label: "Access log" });
  return (
    <StaffShell staff={staff} nav={nav}>
      {children}
    </StaffShell>
  );
}
