import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffSignInForm } from "@/components/staff/sign-in-form";
import { getSignedInUser, getStaff } from "@/lib/session";
import { staffHome } from "@/lib/services/staff";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function StaffSignInPage() {
  const user = await getSignedInUser();
  const staff = user ? await getStaff(user.id) : null;
  if (staff) redirect(staffHome(staff.role));
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.6px] text-ink">Sign in to CrossDx</h1>
        <p className="text-[14px] leading-[21px] text-body">For CrossDx admins, case managers and specialists. Patients sign in with their phone number.</p>
      </div>
      <StaffSignInForm />
    </>
  );
}
