import { db } from "@/lib/db";
import { MAX_FILE_BYTES } from "@/lib/files/validate";
import { addRequestReport } from "@/lib/services/requests";
import { getStorage } from "@/lib/storage";
import { getSummarizer } from "@/lib/summaries";
import { errorResponse, sessionUserId } from "../../_auth";

/** Uploads one report (PDF, JPG or PNG) and attaches it to the case. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await sessionUserId(request);
  if (!userId) return Response.json({ error: "Not found" }, { status: 404 });

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a file" }, { status: 400 });
    if (file.size > MAX_FILE_BYTES) return Response.json({ error: `"${file.name}" is larger than 20 MB` }, { status: 413 });
    const recordId = await addRequestReport(db, getStorage(), {
      patientId: userId,
      requestId: id,
      file: { name: file.name, declaredType: file.type || undefined, bytes: new Uint8Array(await file.arrayBuffer()) },
    }, getSummarizer());
    return Response.json({ recordId });
  } catch (error) {
    return errorResponse(error, { route: "reports", caseId: id, userId });
  }
}
