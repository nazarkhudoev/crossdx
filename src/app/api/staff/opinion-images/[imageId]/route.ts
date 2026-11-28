import { db } from "@/lib/db";
import { logAccess } from "@/lib/services/access";
import { getOpinionImage } from "@/lib/services/specialist";
import { getStorage } from "@/lib/storage";
import { fileResponse, notFound, staffFromRequest } from "../../_staff";

/** An opinion image: for admins and case managers, and for the specialist who added it. */
export async function GET(request: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const { imageId } = await params;
  const staff = await staffFromRequest(request);
  if (!staff) return notFound();
  const image = await getOpinionImage(db, imageId);
  if (!image) return notFound();
  const allowed = staff.role === "admin" || staff.role === "case_manager" || (staff.expertId !== null && staff.expertId === image.expertId);
  if (!allowed) return notFound();
  const bytes = await getStorage().read(image.storageKey!).catch(() => null);
  if (!bytes) return notFound();
  if (staff.role !== "specialist") await logAccess(db, staff, { action: "opinion_image.view", requestId: image.caseId, resourceId: imageId });
  return fileResponse(bytes, image.mimeType!, { cache: true });
}
