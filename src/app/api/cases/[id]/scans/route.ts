import { db } from "@/lib/db";
import { MAX_DICOM_FILE_BYTES } from "@/lib/files/dicom";
import { addScanFile } from "@/lib/services/requests";
import { getStorage } from "@/lib/storage";
import { errorResponse, sessionUserId } from "../../_auth";

/** Uploads one DICOM file. The browser sends a folder one file at a time, so no request gets large. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await sessionUserId(request);
  if (!userId) return Response.json({ error: "Not found" }, { status: 404 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_DICOM_FILE_BYTES) return Response.json({ error: "The file is larger than 200 MB" }, { status: 413 });

  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    const result = await addScanFile(db, getStorage(), { patientId: userId, requestId: id, bytes });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error, { route: "scans", caseId: id, userId });
  }
}
