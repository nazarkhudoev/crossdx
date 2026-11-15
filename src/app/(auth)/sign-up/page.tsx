import type { Metadata } from "next";
import { PhoneForm } from "@/components/registration/phone-form";
import { RegistrationShell } from "@/components/registration/shell";

export const metadata: Metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <RegistrationShell context="PATIENT SIGN UP">
      <PhoneForm flow="sign-up" />
    </RegistrationShell>
  );
}
