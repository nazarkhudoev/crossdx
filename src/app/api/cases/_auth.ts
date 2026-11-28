import { auth } from "@/lib/auth";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { logger } from "@/lib/logger";

/** The signed-in user's ID, or null. */
export async function sessionUserId(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}

/** Maps service errors to JSON responses the upload widgets can show. */
export function errorResponse(error: unknown, context: Record<string, unknown>): Response {
  if (error instanceof NotFoundError) return Response.json({ error: "Not found" }, { status: 404 });
  if (error instanceof DomainError) return Response.json({ error: error.message }, { status: 422 });
  logger.error("case upload failed", { ...context, error: String(error) });
  return Response.json({ error: "The upload failed. Please try again." }, { status: 500 });
}
