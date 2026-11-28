import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RequestSubmitForm } from "@/components/cases/request-submit-form";
import { TrustAssurances, WhatHappensNext } from "@/components/cases/request-steps";
import { CaseProgress } from "@/components/registration/progress";
import { RegistrationShell } from "@/components/registration/shell";
import { db } from "@/lib/db";
import { getCaseForPatient } from "@/lib/queries/cases";
import { requirePatient } from "@/lib/session";

export const metadata: Metadata = { title: "Request" };

/** Step 3: the patient sends the case to the CrossDx team, then sees what happens next. */
export default async function CaseRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePatient();
  const found = await getCaseForPatient(db, user.id, (await params).id);
  if (!found) notFound();

  if (found.requestStatus === "draft") {
    if (!found.filesConfirmedAt) redirect(`/cases/${found.id}/scans`);
    if (!found.questionsSavedAt) redirect(`/cases/${found.id}/questions`);
    return (
      <RegistrationShell context="UPLOAD MED FILES" prompt="none">
        <div className="flex w-full max-w-[706px] flex-col items-center gap-[40px] py-[8px] sm:gap-[55px]">
          <CaseProgress current={3} />
          <div className="flex w-full flex-col gap-[12px]">
            <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading">
              Submit your request
            </h1>
            <p className="text-[15px] leading-[22px] text-body">
              Our medical team will review your case, select the most appropriate specialists, and notify you with the
              details and payment information.
            </p>
          </div>
          <WhatHappensNext />
          <TrustAssurances />
          <RequestSubmitForm caseId={found.id} />
        </div>
      </RegistrationShell>
    );
  }

  if (found.requestStatus !== "submitted") redirect(`/portal/cases/${found.id}`);

  return (
    <RegistrationShell context="UPLOAD MED FILES" prompt="none">
      <div className="flex w-full max-w-[1000px] flex-col items-center gap-[40px] py-[8px] sm:gap-[48px]">
        <div className="w-full max-w-[706px]">
          <CaseProgress current={3} />
        </div>
        <div className="flex w-full flex-col items-center gap-[32px] lg:flex-row lg:items-start lg:gap-[30px]">
          <Image
            src="/request-submitted.png"
            alt=""
            width={421}
            height={427}
            priority
            className="w-[220px] shrink-0 sm:w-[276px]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-[16px]">
            <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-teal-heading sm:text-[35px] sm:leading-[46px] sm:tracking-[-1.1px]">
              Your request has been submitted!
            </h1>
            <p className="text-[15px] leading-[22px] text-body sm:text-[17px] sm:leading-[28px]">
              Our medical team will review your case, select the most appropriate specialists, and notify you with the
              details and payment information.
            </p>
            <WhatHappensNext compact />
          </div>
        </div>
        <TrustAssurances />
        <Link
          href={`/portal/cases/${found.id}`}
          className="flex h-[48px] w-full max-w-[228px] items-center justify-center rounded-[10px] bg-action text-[16px] leading-[24px] font-medium text-white hover:bg-action-hover"
        >
          Continue
        </Link>
      </div>
    </RegistrationShell>
  );
}
