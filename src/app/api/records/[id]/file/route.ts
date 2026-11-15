import { randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getRecordForPatient } from "@/lib/queries/records";
import { getStorage } from "@/lib/storage";

/**
 * Private document delivery. The file is only streamed to the signed-in
 * patient who owns the record; everyone else gets the same 404.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const log = logger.child({ requestId: request.headers.get("x-request-id") ?? randomUUID(), recordId: id });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    log.warn("document download refused: not signed in");
    return new Response("Not found", { status: 404 });
  }

  const record = await getRecordForPatient(db, session.user.id, id);
  if (!record) {
    log.warn("document download refused: no access", { userId: session.user.id });
    return new Response("Not found", { status: 404 });
  }

  let bytes: Buffer;
  try {
    bytes = await getStorage().read(record.storageKey);
  } catch (error) {
    log.error("document missing from storage", { userId: session.user.id, error: String(error) });
    return new Response("Not found", { status: 404 });
  }

  const download = new URL(request.url).searchParams.has("download");
  const asciiName = record.originalFilename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const disposition = `${download ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(record.originalFilename)}`;

  log.info("document delivered", { userId: session.user.id, download });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": record.mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
