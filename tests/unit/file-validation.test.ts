import { describe, expect, it } from "vitest";
import { countPdfPages, detectFileType, MAX_FILE_BYTES, sanitizeFilename, validateFile } from "@/lib/files/validate";
import { JPEG_BYTES, PDF_BYTES, PNG_BYTES } from "../helpers";

describe("detectFileType", () => {
  it("recognises PDF, PNG and JPEG by their signatures", () => {
    expect(detectFileType(PDF_BYTES)).toBe("application/pdf");
    expect(detectFileType(PNG_BYTES)).toBe("image/png");
    expect(detectFileType(JPEG_BYTES)).toBe("image/jpeg");
  });

  it("rejects other content", () => {
    expect(detectFileType(new TextEncoder().encode("<html>hello</html>"))).toBeNull();
    expect(detectFileType(new TextEncoder().encode("MZ executable"))).toBeNull();
  });
});

describe("validateFile", () => {
  it("accepts a real PDF", () => {
    expect(validateFile({ bytes: PDF_BYTES, declaredType: "application/pdf" })).toEqual({
      ok: true,
      mimeType: "application/pdf",
      extension: "pdf",
    });
  });

  it("does not trust the declared type or the filename", () => {
    const script = new TextEncoder().encode("#!/bin/sh\nrm -rf /");
    expect(validateFile({ bytes: script, declaredType: "application/pdf" })).toEqual({
      ok: false,
      reason: "unsupported_type",
    });
  });

  it("rejects a file whose content and declared type disagree", () => {
    expect(validateFile({ bytes: PNG_BYTES, declaredType: "application/pdf" })).toEqual({
      ok: false,
      reason: "type_mismatch",
    });
  });

  it("rejects empty and oversized files", () => {
    expect(validateFile({ bytes: new Uint8Array() })).toEqual({ ok: false, reason: "empty" });
    const big = new Uint8Array(MAX_FILE_BYTES + 1);
    big.set(PDF_BYTES);
    expect(validateFile({ bytes: big })).toEqual({ ok: false, reason: "too_large" });
  });
});

describe("helpers", () => {
  it("counts PDF pages without counting the page tree", () => {
    expect(countPdfPages(PDF_BYTES)).toBe(2);
    expect(countPdfPages(new TextEncoder().encode("%PDF-1.4 nothing"))).toBeNull();
  });

  it("strips paths and unsafe characters from filenames", () => {
    expect(sanitizeFilename("C:\\Users\\me\\scan.pdf")).toBe("scan.pdf");
    expect(sanitizeFilename('../../etc/pa"ss<wd>.png')).toBe("passwd.png");
    expect(sanitizeFilename("")).toBe("file");
  });
});
