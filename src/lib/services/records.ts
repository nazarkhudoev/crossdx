import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { medicalRecord } from "@/lib/db/schema";
import { type RecordCategory, titleFromFilename } from "@/lib/domain/records";
import {
  countPdfPages,
  FILE_ERROR_MESSAGES,
  MAX_FILES_PER_UPLOAD,
  sanitizeFilename,
  validateFile,
} from "@/lib/files/validate";
import type { FileStorage } from "@/lib/storage";
import type { RecordDetailsInput } from "@/lib/validation";
import { recordActivity } from "./activity";
import { DomainError, NotFoundError } from "./errors";

export type UploadFile = { name: string; declaredType?: string; bytes: Uint8Array };

type UploadInput = {
  patientId: string;
  category: RecordCategory;
  notes: string | null;
  files: UploadFile[];
  today?: string;
};

/**
 * Validates every file first, then stores the files and writes their rows in
 * one transaction. If anything fails, stored files are removed again, so the
 * disk and the database never disagree.
 */
export async function uploadRecords(db: Database, storage: FileStorage, input: UploadInput): Promise<string[]> {
  if (input.files.length === 0) throw new DomainError("Add at least one file");
  if (input.files.length > MAX_FILES_PER_UPLOAD) {
    throw new DomainError(`You can upload up to ${MAX_FILES_PER_UPLOAD} files at a time`);
  }

  const prepared = input.files.map((file) => {
    const name = sanitizeFilename(file.name);
    const result = validateFile({ bytes: file.bytes, declaredType: file.declaredType });
    if (!result.ok) throw new DomainError(`"${name}" ${FILE_ERROR_MESSAGES[result.reason]}`);
    return {
      name,
      bytes: file.bytes,
      mimeType: result.mimeType,
      storageKey: `${input.patientId}/${randomUUID()}.${result.extension}`,
      pageCount: result.mimeType === "application/pdf" ? countPdfPages(file.bytes) : 1,
    };
  });

  const documentDate = input.today ?? new Date().toISOString().slice(0, 10);
  const saved: string[] = [];
  try {
    for (const file of prepared) {
      await storage.save(file.storageKey, file.bytes);
      saved.push(file.storageKey);
    }
    return await db.transaction(async (tx) => {
      const rows = await tx
        .insert(medicalRecord)
        .values(
          prepared.map((file) => ({
            patientId: input.patientId,
            title: titleFromFilename(file.name),
            category: input.category,
            documentDate,
            notes: input.notes,
            originalFilename: file.name,
            storageKey: file.storageKey,
            mimeType: file.mimeType,
            sizeBytes: file.bytes.length,
            pageCount: file.pageCount,
          })),
        )
        .returning({ id: medicalRecord.id, title: medicalRecord.title });
      for (const row of rows) {
        await recordActivity(tx, {
          patientId: input.patientId,
          type: "record.uploaded",
          summary: `Uploaded "${row.title}"`,
          metadata: { recordId: row.id },
        });
      }
      return rows.map((row) => row.id);
    });
  } catch (error) {
    await Promise.allSettled(saved.map((key) => storage.delete(key)));
    throw error;
  }
}

export async function updateRecordDetails(
  db: Database,
  patientId: string,
  recordId: string,
  input: RecordDetailsInput,
): Promise<void> {
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(medicalRecord)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(medicalRecord.id, recordId), eq(medicalRecord.patientId, patientId)))
      .returning({ id: medicalRecord.id });
    if (updated.length === 0) throw new NotFoundError();
    await recordActivity(tx, {
      patientId,
      type: "record.updated",
      summary: `Updated "${input.title}"`,
      metadata: { recordId },
    });
  });
}

/** Deletes the row first (inside a transaction), then the stored file. */
export async function deleteRecord(
  db: Database,
  storage: FileStorage,
  patientId: string,
  recordId: string,
): Promise<void> {
  const storageKey = await db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(medicalRecord)
      .where(and(eq(medicalRecord.id, recordId), eq(medicalRecord.patientId, patientId)))
      .returning({ storageKey: medicalRecord.storageKey, title: medicalRecord.title });
    if (!deleted) throw new NotFoundError();
    await recordActivity(tx, {
      patientId,
      type: "record.deleted",
      summary: `Deleted "${deleted.title}"`,
    });
    return deleted.storageKey;
  });
  await storage.delete(storageKey);
}
