import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CHECKSUM_HEADER, dicomTransferResponse } from "@/lib/files/dicom-transfer";
import { DamagedDownload, verifyDownload } from "@/lib/dicom-viewer/dicom/verify-download";
import { makeDicom } from "../helpers";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const toArrayBuffer = (b: Uint8Array) => new Uint8Array(b).buffer;
const original = makeDicom({ studyUid: "1.2", sopUid: "1.2.3", image: { rows: 64, cols: 64 } });

describe("DICOM transfer", () => {
  it("sends the original bytes with their checksum, and lets no cache keep them", async () => {
    const response = dicomTransferResponse(original, { "Content-Disposition": "inline" });
    expect(Buffer.compare(Buffer.from(await response.arrayBuffer()), Buffer.from(original))).toBe(0);
    expect(response.headers.get(CHECKSUM_HEADER)).toBe(sha(original));
    expect(response.headers.get("content-type")).toBe("application/dicom");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("DICOM viewer: checking downloads", () => {
  const expected = { size: original.length, sha256: sha(original) };

  it("accepts the exact file", async () => {
    await expect(verifyDownload(toArrayBuffer(original), expected)).resolves.toBeUndefined();
  });

  it("refuses a cut-off file", async () => {
    await expect(verifyDownload(toArrayBuffer(original.slice(0, -2)), expected)).rejects.toThrow(DamagedDownload);
  });

  it("refuses a file in which a single bit changed", async () => {
    const changed = new Uint8Array(original);
    changed[changed.length - 1000]! ^= 1;
    await expect(verifyDownload(toArrayBuffer(changed), expected)).rejects.toThrow("damaged");
  });
});
