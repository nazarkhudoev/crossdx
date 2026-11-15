import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import type { FileStorage } from "@/lib/storage";

/** Empties every table; cascades from "user" cover all patient data. */
export async function resetDatabase() {
  await db.execute(sql`truncate table "user", "verification" restart identity cascade`);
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
