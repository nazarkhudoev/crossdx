import { db } from "@/lib/db";
import { renderDicomImage } from "@/lib/files/dicom";
import { logAccess } from "@/lib/services/access";
import { getScanFile } from "@/lib/services/specialist";
import { getStorage } from "@/lib/storage";
import { fileResponse, notFound, staffForRequest } from "../../../../../../_staff";

/**
 * One slice for the viewer, as a PNG; with ?download, the original DICOM file
 * (logged). Compressed or colour files can't be shown yet: 415, so the viewer can say so.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; scanId: string; fileId: string }> }) {
  const { id, scanId, fileId } = await params;
  const staff = await staffForRequest(request, id);
  if (!staff) return notFound();
  const file = await getScanFile(db, id, scanId, fileId);
  if (!file) return notFound();
  const bytes = await getStorage().read(file.storageKey).catch(() => null);
  if (!bytes) return notFound();
  if (new URL(request.url).searchParams.has("download")) {
    await logAccess(db, staff, { action: "scan.download", requestId: id, resourceId: fileId });
    return fileResponse(bytes, "application/dicom", { filename: `${file.sop}.dcm`, download: true });
  }
  const png = renderDicomImage(bytes);
  if (!png) return new Response("This image can't be shown in the viewer", { status: 415 });
  return fileResponse(png, "image/png", { cache: true });
}
