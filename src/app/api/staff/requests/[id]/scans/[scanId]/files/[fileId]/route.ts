import { db } from "@/lib/db";
import { getScanFile } from "@/lib/services/specialist";
import { getStorage } from "@/lib/storage";
import { fileResponse, notFound, staffForRequest } from "../../../../../../_staff";

/**
 * One original DICOM file, unchanged, for the DICOM viewer to load into the
 * browser. Opening the viewer is logged once per series by the viewer page,
 * not once per file. Same access rule as every other staff file route.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; scanId: string; fileId: string }> }) {
  const { id, scanId, fileId } = await params;
  const staff = await staffForRequest(request, id);
  if (!staff) return notFound();
  const file = await getScanFile(db, id, scanId, fileId);
  if (!file) return notFound();
  const bytes = await getStorage().read(file.storageKey).catch(() => null);
  if (!bytes) return notFound();
  return fileResponse(bytes, "application/dicom", { filename: `${file.sop}.dcm` });
}
