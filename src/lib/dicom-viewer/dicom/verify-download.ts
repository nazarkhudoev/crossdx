/** A downloaded file that isn't exactly the file that was sent. */
export class DamagedDownload extends Error {}

/**
 * Checks a downloaded file against the size recorded when it was uploaded and
 * the checksum sent with it. A cut-off or altered file must never be shown: a
 * damaged image can look like a finding, or hide one.
 */
export async function verifyDownload(bytes: ArrayBuffer, expected: { size?: number; sha256?: string | null }) {
  if (expected.size !== undefined && bytes.byteLength !== expected.size) {
    throw new DamagedDownload(`it arrived incomplete (${bytes.byteLength} of ${expected.size} bytes)`);
  }
  // Browsers offer hashing only on secure pages (HTTPS or localhost).
  if (expected.sha256 && globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
    if (hex !== expected.sha256.toLowerCase()) throw new DamagedDownload("it was damaged on the way");
  }
}
