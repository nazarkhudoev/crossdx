import type { Metadata } from "next";
import { RegistrationShell } from "@/components/registration/shell";
import { UploadForm } from "@/components/upload-form";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Upload your medical files" };

export default async function SignUpRecordsPage() {
  await requirePatient();

  return (
    <RegistrationShell context="UPLOAD MED FILES" align="top" prompt="none">
      <UploadForm next="onboarding" secondary={{ href: "/portal", label: "Skip for now" }} />
    </RegistrationShell>
  );
}
