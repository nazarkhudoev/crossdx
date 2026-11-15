import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { medicalRecord } from "@/lib/db/schema";
import type { RecordCategory, RecordSort } from "@/lib/domain/records";

export type MedicalRecordRow = typeof medicalRecord.$inferSelect;

type ListOptions = { category?: RecordCategory; search?: string; sort?: RecordSort; limit?: number };

export async function listRecords(db: Database, patientId: string, options: ListOptions = {}) {
  const filters = [eq(medicalRecord.patientId, patientId)];
  if (options.category) filters.push(eq(medicalRecord.category, options.category));
  const search = options.search?.trim();
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    const match = or(
      ilike(medicalRecord.title, pattern),
      ilike(medicalRecord.facility, pattern),
      ilike(medicalRecord.doctor, pattern),
      ilike(medicalRecord.originalFilename, pattern),
    );
    if (match) filters.push(match);
  }
  const order =
    options.sort === "oldest"
      ? [asc(medicalRecord.documentDate), asc(medicalRecord.createdAt)]
      : options.sort === "title"
        ? [asc(medicalRecord.title)]
        : [desc(medicalRecord.documentDate), desc(medicalRecord.createdAt)];

  return db
    .select()
    .from(medicalRecord)
    .where(and(...filters))
    .orderBy(...order)
    .limit(options.limit ?? 200);
}

export async function countRecords(db: Database, patientId: string): Promise<number> {
  const [row] = await db.select({ value: count() }).from(medicalRecord).where(eq(medicalRecord.patientId, patientId));
  return row?.value ?? 0;
}

/** Resource-level check: a record is only returned to the patient who owns it. */
export async function getRecordForPatient(db: Database, patientId: string, recordId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(recordId)) return null;
  const [row] = await db
    .select()
    .from(medicalRecord)
    .where(and(eq(medicalRecord.id, recordId), eq(medicalRecord.patientId, patientId)))
    .limit(1);
  return row ?? null;
}
