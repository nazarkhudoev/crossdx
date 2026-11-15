import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { signOutAction } from "@/app/actions";
import { ProfileForm } from "@/components/portal/profile-form";
import { WorkspaceHeader } from "@/components/portal/workspace-header";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/domain/phone";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { user, profile } = await requirePatient();

  return (
    <>
      <WorkspaceHeader page="Profile" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[40px] lg:px-[40px]">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Profile</h1>
          <p className="text-[15px] text-muted">Your personal details and account.</p>
        </div>

        <div className="flex w-full max-w-[500px] items-center gap-[8px] rounded-[10px] bg-success-surface px-[14px] py-[11px] text-[12px] leading-[18px] text-teal">
          <CircleCheck size={17} strokeWidth={1.75} className="shrink-0" />
          <span>Phone verified</span>
          <span className="flex-1 text-right">{user.phoneNumber ? formatPhone(user.phoneNumber) : ""}</span>
        </div>

        <ProfileForm
          values={{
            firstName: profile.firstName,
            lastName: profile.lastName,
            dateOfBirth: profile.dateOfBirth,
            gender: profile.gender,
            preferredLanguage: profile.preferredLanguage,
          }}
        />

        <form action={signOutAction} className="flex max-w-[500px] flex-col items-start gap-[12px] border-t border-line pt-[24px]">
          <p className="text-[13px] leading-[20px] text-body">Log out of CrossDx on this device.</p>
          <Button type="submit" variant="secondary">
            Log out
          </Button>
        </form>
      </div>
    </>
  );
}
