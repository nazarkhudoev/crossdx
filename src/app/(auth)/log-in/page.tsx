import type { Metadata } from "next";
import { PhoneForm } from "@/components/registration/phone-form";
import { RegistrationShell } from "@/components/registration/shell";

export const metadata: Metadata = { title: "Log in" };

export default function LogInPage() {
  return (
    <RegistrationShell context="PATIENT LOG IN" prompt="sign-up">
      <PhoneForm flow="log-in" />
    </RegistrationShell>
  );
}
