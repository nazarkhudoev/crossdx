import type { Metadata } from "next";
import { WorkspaceHeader } from "@/components/portal/workspace-header";
import { UploadForm } from "@/components/upload-form";

export const metadata: Metadata = { title: "Upload record" };

export default function UploadRecordPage() {
  return (
    <>
      <WorkspaceHeader page="Medical Records" />
      <div className="px-[20px] pt-[36px] pb-[40px] lg:px-[40px]">
        <UploadForm next="portal" secondary={{ href: "/portal/records", label: "Back" }} />
      </div>
    </>
  );
}
