import { db } from "@/lib/db";
import { getScanThumbnailForPatient } from "@/lib/queries/cases";
import { getStorage } from "@/lib/storage";
import { sessionUserId } from "../../../../_auth";

/** A scan series' preview image, served only to the patient who owns the case. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; scanId: string }> }) {
  const { id, scanId } = await params;
  const userId = await sessionUserId(request);
  const key = userId ? await getScanThumbnailForPatient(db, userId, id, scanId) : null;
  const bytes = key ? await getStorage().read(key).catch(() => null) : null;
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
