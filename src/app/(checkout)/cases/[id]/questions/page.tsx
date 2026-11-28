import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { QuestionsForm } from "@/components/cases/questions-form";
import { CaseProgress } from "@/components/registration/progress";
import { RegistrationShell } from "@/components/registration/shell";
import { loadDraftCase } from "@/lib/cases/load";

export const metadata: Metadata = { title: "Questions" };

export default async function CaseQuestionsPage({ params }: { params: Promise<{ id: string }> }) {
  const draft = await loadDraftCase((await params).id);
  if (!draft.filesConfirmedAt) redirect(`/cases/${draft.id}/scans`);

  return (
    <RegistrationShell context="UPLOAD MED FILES" prompt="none">
      <div className="flex w-full max-w-[704px] flex-col gap-[24px] py-[8px]">
        <CaseProgress current={2} />
        <QuestionsForm caseId={draft.id} reason={draft.reason ?? ""} questions={draft.questions.map((q) => q.text)} />
      </div>
    </RegistrationShell>
  );
}
