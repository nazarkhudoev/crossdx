import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { canStaffOpenRequest } from "@/lib/services/access";
import { getStaffMember, type StaffContext } from "@/lib/services/staff";

/** The signed-in, active staff member, or null. */
export async function staffFromRequest(request: Request): Promise<StaffContext | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return session ? getStaffMember(db, session.user.id) : null;
}

/** The staff member, if they may open this request; null otherwise (answer with 404). */
export async function staffForRequest(request: Request, requestId: string): Promise<StaffContext | null> {
  const staff = await staffFromRequest(request);
  if (!staff) return null;
  return (await canStaffOpenRequest(db, staff, requestId)) ? staff : null;
}

export const notFound = () => new Response("Not found", { status: 404 });

export function contentDisposition(filename: string, download = false) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export function fileResponse(bytes: Uint8Array, contentType: string, options: { filename?: string; download?: boolean; cache?: boolean } = {}) {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(bytes.length),
    "Cache-Control": options.cache ? "private, max-age=3600" : "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (options.filename) headers["Content-Disposition"] = contentDisposition(options.filename, options.download);
  return new Response(new Uint8Array(bytes), { headers });
}
