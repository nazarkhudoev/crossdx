export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 5;

export const ALLOWED_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

const EXTENSIONS: Record<AllowedMimeType, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

/** Reads the file's leading bytes and returns its real type, or null if it is not allowed. */
export function detectFileType(bytes: Uint8Array): AllowedMimeType | null {
  // "%PDF-"; a few bytes of leading junk are tolerated, as PDF readers do.
  const head = bytes.subarray(0, 1024);
  for (let i = 0; i <= Math.min(head.length - 5, 1019); i++) {
    if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d], i)) return "application/pdf";
    if (i === 0 && (startsWith(head, PNG_SIGNATURE) || startsWith(head, [0xff, 0xd8, 0xff]))) break;
  }
  if (startsWith(bytes, PNG_SIGNATURE)) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  return null;
}

export type FileValidation =
  | { ok: true; mimeType: AllowedMimeType; extension: string }
  | { ok: false; reason: "empty" | "too_large" | "unsupported_type" | "type_mismatch" };

/**
 * Validates an upload by its content signature. The declared MIME type and
 * the filename are only cross-checked; they are never trusted on their own.
 */
export function validateFile(input: { bytes: Uint8Array; declaredType?: string }): FileValidation {
  if (input.bytes.length === 0) return { ok: false, reason: "empty" };
  if (input.bytes.length > MAX_FILE_BYTES) return { ok: false, reason: "too_large" };
  const detected = detectFileType(input.bytes);
  if (!detected) return { ok: false, reason: "unsupported_type" };
  const declared = input.declaredType?.toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== detected) {
    return { ok: false, reason: "type_mismatch" };
  }
  return { ok: true, mimeType: detected, extension: EXTENSIONS[detected] };
}

export const FILE_ERROR_MESSAGES: Record<Extract<FileValidation, { ok: false }>["reason"], string> = {
  empty: "is empty",
  too_large: "is larger than 20 MB",
  unsupported_type: "is not a PDF, JPG or PNG file",
  type_mismatch: "does not match its file type",
};

/** Counts pages in a PDF by its page objects. Returns null when it cannot tell. */
export function countPdfPages(bytes: Uint8Array): number | null {
  const text = Buffer.from(bytes).toString("latin1");
  const matches = text.match(/\/Type\s*\/Page(?![s\w])/g);
  return matches && matches.length > 0 ? matches.length : null;
}

/** Keeps a filename safe to show and to send in a download header. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim().slice(0, 180);
  return cleaned || "file";
}
