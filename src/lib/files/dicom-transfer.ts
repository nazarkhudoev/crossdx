import { createHash } from "node:crypto";

export const CHECKSUM_HEADER = "X-Content-SHA256";

/**
 * The response for one original DICOM file, with its SHA-256 so the viewer can
 * check that it received exactly this file. In production Caddy compresses it
 * in transit (losslessly, see deploy/Caddyfile); the app can't, because Next.js
 * removes Content-Encoding and Content-Length from route responses.
 */
export function dicomTransferResponse(bytes: Uint8Array, headers: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...headers,
      "Content-Type": "application/dicom",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      [CHECKSUM_HEADER]: createHash("sha256").update(bytes).digest("hex"),
    },
  });
}
