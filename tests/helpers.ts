import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import type { FileStorage } from "@/lib/storage";

/** Empties every table; cascades from "user" cover all patient data. */
export async function resetDatabase() {
  await db.execute(sql`truncate table "user", "verification", "invoice", "payment", "medical_request", "case", "expert", "staff_invitation", "access_log" restart identity cascade`);
}

export async function createUser(phone = `+9929${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`) {
  const id = randomUUID();
  await db.insert(user).values({
    id,
    name: phone,
    email: `${id}@phone.crossdx.invalid`,
    phoneNumber: phone,
    phoneNumberVerified: true,
  });
  return id;
}

/** In-memory storage that can be told to fail, to exercise cleanup paths. */
export class MemoryStorage implements FileStorage {
  files = new Map<string, Uint8Array>();
  failOnSaveNumber: number | null = null;
  private saves = 0;

  async save(key: string, bytes: Uint8Array) {
    this.saves += 1;
    if (this.failOnSaveNumber === this.saves) throw new Error("disk full");
    this.files.set(key, bytes);
  }
  async read(key: string) {
    const bytes = this.files.get(key);
    if (!bytes) throw new Error("missing");
    return Buffer.from(bytes);
  }
  async delete(key: string) {
    this.files.delete(key);
  }
}

export const PDF_BYTES = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj << /Type /Pages /Count 2 >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Type /Page >> endobj\n%%EOF",
);
export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);

/** Builds a minimal, valid DICOM Part 10 file (explicit VR little endian). */
export function makeDicom(fields: {
  studyUid: string;
  sopUid: string;
  seriesUid?: string;
  seriesDescription?: string;
  seriesNumber?: number;
  instanceNumber?: number;
  modality?: string;
  studyDate?: string;
  patientName?: string;
  description?: string;
  /** Adds a 16-bit greyscale image of this size: a bright square on a dark background. */
  image?: { rows: number; cols: number; window?: [number, number] };
}): Uint8Array {
  const element = (group: number, elem: number, vr: string, value: string | Buffer) => {
    let data = typeof value === "string" ? Buffer.from(value, "ascii") : value;
    if (data.length % 2 === 1) data = Buffer.concat([data, Buffer.from(vr === "UI" ? "\0" : " ")]);
    if (vr === "OW" || vr === "OB") {
      const head = Buffer.alloc(12);
      head.writeUInt16LE(group, 0);
      head.writeUInt16LE(elem, 2);
      head.write(vr, 4, "ascii");
      head.writeUInt32LE(data.length, 8);
      return Buffer.concat([head, data]);
    }
    const head = Buffer.alloc(8);
    head.writeUInt16LE(group, 0);
    head.writeUInt16LE(elem, 2);
    head.write(vr, 4, "ascii");
    head.writeUInt16LE(data.length, 6);
    return Buffer.concat([head, data]);
  };
  const us = (n: number) => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(n);
    return b;
  };
  const metaBody = Buffer.concat([
    element(0x0002, 0x0002, "UI", "1.2.840.10008.5.1.4.1.1.4"),
    element(0x0002, 0x0003, "UI", fields.sopUid),
    element(0x0002, 0x0010, "UI", "1.2.840.10008.1.2.1"),
  ]);
  const groupLength = Buffer.alloc(4);
  groupLength.writeUInt32LE(metaBody.length);
  const meta = Buffer.concat([element(0x0002, 0x0000, "UL", groupLength), metaBody]);
  const dataset = Buffer.concat([
    element(0x0008, 0x0018, "UI", fields.sopUid),
    element(0x0008, 0x0020, "DA", fields.studyDate ?? "20261212"),
    element(0x0008, 0x0060, "CS", fields.modality ?? "MR"),
    element(0x0008, 0x1030, "LO", fields.description ?? "Brain MRI"),
    ...(fields.seriesDescription ? [element(0x0008, 0x103e, "LO", fields.seriesDescription)] : []),
    element(0x0010, 0x0010, "PN", fields.patientName ?? "Nazarkhudoev^Shukhrat"),
    element(0x0020, 0x000d, "UI", fields.studyUid),
    ...(fields.seriesUid ? [element(0x0020, 0x000e, "UI", fields.seriesUid)] : []),
    ...(fields.seriesNumber !== undefined ? [element(0x0020, 0x0011, "IS", String(fields.seriesNumber))] : []),
    ...(fields.instanceNumber !== undefined ? [element(0x0020, 0x0013, "IS", String(fields.instanceNumber))] : []),
    ...(fields.image
      ? [
          element(0x0028, 0x0002, "US", us(1)),
          element(0x0028, 0x0004, "CS", "MONOCHROME2"),
          element(0x0028, 0x0010, "US", us(fields.image.rows)),
          element(0x0028, 0x0011, "US", us(fields.image.cols)),
          element(0x0028, 0x0100, "US", us(16)),
          element(0x0028, 0x0101, "US", us(16)),
          element(0x0028, 0x0102, "US", us(15)),
          element(0x0028, 0x0103, "US", us(0)),
          ...(fields.image.window
            ? [
                element(0x0028, 0x1050, "DS", String(fields.image.window[0])),
                element(0x0028, 0x1051, "DS", String(fields.image.window[1])),
              ]
            : []),
          element(0x7fe0, 0x0010, "OW", squareImage(fields.image.rows, fields.image.cols)),
        ]
      : []),
  ]);
  return new Uint8Array(Buffer.concat([Buffer.alloc(128), Buffer.from("DICM"), meta, dataset]));
}

/** A dark image (value 100) with a bright centred square (value 1100), 16-bit little endian. */
function squareImage(rows: number, cols: number): Buffer {
  const out = Buffer.alloc(rows * cols * 2);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const inside = y >= rows / 4 && y < (rows * 3) / 4 && x >= cols / 4 && x < (cols * 3) / 4;
      out.writeUInt16LE(inside ? 1100 : 100, (y * cols + x) * 2);
    }
  }
  return out;
}
