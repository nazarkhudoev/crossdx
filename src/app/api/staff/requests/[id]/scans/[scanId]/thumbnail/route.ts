import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requestScan } from "@/lib/db/schema";
import { getStorage } from "@/lib/storage";
import { fileResponse, notFound, staffForRequest } from "../../../../../_staff";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; scanId: string }> }) {
  const { id, scanId } = await params;
  if (!(await staffForRequest(request, id)) || !/^[0-9a-f-]{36}$/i.test(scanId)) return notFound();
  const [scan] = await db
    .select({ key: requestScan.thumbnailKey })
    .from(requestScan)
    .where(and(eq(requestScan.id, scanId), eq(requestScan.requestId, id)))
    .limit(1);
  if (!scan?.key) return notFound();
  const bytes = await getStorage().read(scan.key).catch(() => null);
  return bytes ? fileResponse(bytes, "image/png", { cache: true }) : notFound();
}
