import { db } from "@/lib/db";
import { logAccess } from "@/lib/services/access";
import { getRequestRecord } from "@/lib/services/specialist";
import { getStorage } from "@/lib/storage";
import { fileResponse, notFound, staffForRequest } from "../../../../_staff";

/** A report the patient attached, for staff who may open the case. Every opening is logged. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; recordId: string }> }) {
  const { id, recordId } = await params;
  const staff = await staffForRequest(request, id);
  if (!staff) return notFound();
  const record = await getRequestRecord(db, id, recordId);
  if (!record) return notFound();
  const bytes = await getStorage().read(record.storageKey).catch(() => null);
  if (!bytes) return notFound();
  const download = new URL(request.url).searchParams.has("download");
  await logAccess(db, staff, { action: download ? "report.download" : "report.view", requestId: id, resourceId: recordId });
  return fileResponse(bytes, record.mimeType, { filename: record.originalFilename, download });
}
