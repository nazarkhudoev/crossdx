import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { addOpinionImage, MAX_OPINION_IMAGE_BYTES } from "@/lib/services/case-workflow";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { getMyAssignment } from "@/lib/services/specialist";
import { getStorage } from "@/lib/storage";
import { staffFromRequest } from "../../../_staff";

/** A specialist adds an image (a viewer capture or an uploaded picture) to their draft opinion. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await staffFromRequest(request);
  if (!staff || staff.role !== "specialist") return Response.json({ error: "Not found" }, { status: 404 });
  try {
    await getMyAssignment(db, staff, id);
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > MAX_OPINION_IMAGE_BYTES + 100_000) throw new DomainError("Images must be under 10 MB");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new DomainError("Choose an image");
    const imageId = await addOpinionImage(db, getStorage(), {
      assignmentId: id,
      title: String(form.get("title") ?? ""),
      findings: String(form.get("findings") ?? ""),
      bytes: new Uint8Array(await file.arrayBuffer()),
      mimeType: file.type,
    });
    return Response.json({ id: imageId });
  } catch (error) {
    if (error instanceof NotFoundError) return Response.json({ error: "Not found" }, { status: 404 });
    if (error instanceof DomainError) return Response.json({ error: error.message }, { status: 422 });
    logger.error("opinion image upload failed", { assignmentId: id, error: String(error) });
    return Response.json({ error: "The image couldn't be saved. Please try again." }, { status: 500 });
  }
}
