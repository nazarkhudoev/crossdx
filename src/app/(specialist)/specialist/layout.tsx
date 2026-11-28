import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/staff-shell";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: { default: "My cases", template: "%s · CrossDx" }, robots: { index: false } };

/** The specialist's workspace: only their own assignments. */
export default async function SpecialistLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff(["specialist"]);
  return (
    <StaffShell staff={staff} nav={[{ href: "/specialist", label: "My cases" }]}>
      {children}
    </StaffShell>
  );
}
