import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegistrationShell } from "@/components/registration/shell";
import { VerifyForm } from "@/components/registration/verify-form";
import { formatPhone, isValidE164 } from "@/lib/domain/phone";
import { OTP_LENGTH, OTP_RESEND_SECONDS, peekDevCode } from "@/lib/sms";

export const metadata: Metadata = { title: "Verify your phone" };

type Props = { searchParams: Promise<{ phone?: string; flow?: string }> };

export default async function VerifyPage({ searchParams }: Props) {
  const { phone, flow } = await searchParams;
  if (!phone || !isValidE164(phone)) redirect("/sign-up");
  const isLogIn = flow === "log-in";

  return (
    <RegistrationShell context={isLogIn ? "PATIENT LOG IN" : "PATIENT SIGN UP"} prompt={isLogIn ? "sign-up" : "log-in"}>
      <VerifyForm
        phone={phone}
        phoneLabel={formatPhone(phone)}
        flow={isLogIn ? "log-in" : "sign-up"}
        codeLength={OTP_LENGTH}
        resendSeconds={OTP_RESEND_SECONDS}
        devCode={peekDevCode(phone)}
      />
    </RegistrationShell>
  );
}
