import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpProfileForm } from "@/components/registration/profile-form";
import { RegistrationShell } from "@/components/registration/shell";
import { formatPhone } from "@/lib/domain/phone";
import { getProfile, requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Your profile" };

export default async function SignUpProfilePage() {
  const user = await requireUser();
  if (await getProfile(user.id)) redirect("/portal");

  return (
    <RegistrationShell context="PATIENT SIGN UP" align="top" prompt="none">
      <SignUpProfileForm phoneLabel={user.phoneNumber ? formatPhone(user.phoneNumber) : ""} />
    </RegistrationShell>
  );
}
