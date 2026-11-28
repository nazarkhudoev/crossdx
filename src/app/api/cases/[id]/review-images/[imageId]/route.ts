import { db } from "@/lib/db";
import { getOpinionImageForPatient } from "@/lib/queries/cases";
import { getStorage } from "@/lib/storage";
import { sessionUserId } from "../../../_auth";

/** An image from a specialist's opinion, served only to the patient who owns the case, once it is completed. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  const { id, imageId } = await params;
  const userId = await sessionUserId(request);
  const image = userId ? await getOpinionImageForPatient(db, userId, id, imageId) : null;
  if (!image?.storageKey || !image.mimeType) return new Response("Not found", { status: 404 });
  const bytes = await getStorage().read(image.storageKey).catch(() => null);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": image.mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
