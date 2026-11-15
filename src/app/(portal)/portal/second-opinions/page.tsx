import { MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState, WorkspaceHeader } from "@/components/portal/workspace-header";

export const metadata: Metadata = { title: "Second Opinions" };

export default function SecondOpinionsPage() {
  return (
    <>
      <WorkspaceHeader page="Second Opinions" />
      <div className="flex flex-col gap-[28px] px-[20px] pt-[36px] pb-[32px] lg:px-[40px]">
        <div className="flex flex-col gap-[8px]">
          <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Second Opinions</h1>
          <p className="text-[15px] text-muted">Ask an international specialist to review your case.</p>
        </div>
        <EmptyState icon={<MessagesSquare size={22} strokeWidth={1.75} />} title="Second opinion requests are coming soon">
          You can&apos;t request a second opinion here yet. Until then, keep your medical records up to date so they are
          ready to send to a specialist.
        </EmptyState>
      </div>
    </>
  );
}
