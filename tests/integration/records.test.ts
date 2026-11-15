import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { activity, medicalRecord } from "@/lib/db/schema";
import { countRecords, getRecordForPatient, listRecords } from "@/lib/queries/records";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { deleteRecord, updateRecordDetails, uploadRecords } from "@/lib/services/records";
import { createUser, MemoryStorage, PDF_BYTES, PNG_BYTES, resetDatabase } from "../helpers";

describe("medical records", () => {
  let patientId: string;
  let storage: MemoryStorage;

  beforeEach(async () => {
    await resetDatabase();
    patientId = await createUser();
    storage = new MemoryStorage();
  });

  const upload = (files = [{ name: "Brain_MRI_Report.pdf", declaredType: "application/pdf", bytes: PDF_BYTES }]) =>
    uploadRecords(db, storage, { patientId, category: "imaging", notes: null, files, today: "2026-10-21" });

  it("stores the file and its metadata, and writes an activity entry", async () => {
    const [id] = await upload();
    const record = await getRecordForPatient(db, patientId, id!);
    expect(record).toMatchObject({
      title: "Brain MRI Report",
      category: "imaging",
      documentDate: "2026-10-21",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.length,
      pageCount: 2,
    });
    expect(storage.files.has(record!.storageKey)).toBe(true);
    const log = await db.select().from(activity).where(eq(activity.patientId, patientId));
    expect(log.map((a) => a.type)).toEqual(["record.uploaded"]);
  });

  it("rejects a disguised file and stores nothing", async () => {
    const fake = { name: "scan.pdf", declaredType: "application/pdf", bytes: new TextEncoder().encode("not a pdf") };
    await expect(upload([{ name: "ok.png", declaredType: "image/png", bytes: PNG_BYTES }, fake])).rejects.toThrow(DomainError);
    expect(storage.files.size).toBe(0);
    expect(await countRecords(db, patientId)).toBe(0);
  });

  it("removes already-stored files when a later step fails", async () => {
    storage.failOnSaveNumber = 2;
    await expect(
      upload([
        { name: "a.pdf", declaredType: "application/pdf", bytes: PDF_BYTES },
        { name: "b.png", declaredType: "image/png", bytes: PNG_BYTES },
      ]),
    ).rejects.toThrow("disk full");
    expect(storage.files.size).toBe(0);
    expect(await countRecords(db, patientId)).toBe(0);
  });

  it("never returns or changes another patient's record", async () => {
    const [id] = await upload();
    const stranger = await createUser();
    expect(await getRecordForPatient(db, stranger, id!)).toBeNull();
    expect(await listRecords(db, stranger)).toEqual([]);
    await expect(deleteRecord(db, storage, stranger, id!)).rejects.toThrow(NotFoundError);
    await expect(
      updateRecordDetails(db, stranger, id!, {
        title: "Mine now", category: "other", documentDate: "2026-01-01", facility: null, doctor: null,
      }),
    ).rejects.toThrow(NotFoundError);
    expect(await countRecords(db, patientId)).toBe(1);
    expect(storage.files.size).toBe(1);
  });

  it("filters, searches and sorts", async () => {
    await upload();
    await uploadRecords(db, storage, {
      patientId, category: "laboratory", notes: null, today: "2026-11-01",
      files: [{ name: "Complete Blood Count.pdf", declaredType: "application/pdf", bytes: PDF_BYTES }],
    });
    expect((await listRecords(db, patientId)).map((r) => r.title)).toEqual(["Complete Blood Count", "Brain MRI Report"]);
    expect((await listRecords(db, patientId, { sort: "oldest" })).map((r) => r.title)[0]).toBe("Brain MRI Report");
    expect((await listRecords(db, patientId, { category: "laboratory" })).length).toBe(1);
    expect((await listRecords(db, patientId, { search: "mri" })).map((r) => r.title)).toEqual(["Brain MRI Report"]);
    expect(await listRecords(db, patientId, { search: "100%" })).toEqual([]);
  });

  it("updates details and deletes the row together with its file", async () => {
    const [id] = await upload();
    await updateRecordDetails(db, patientId, id!, {
      title: "Brain MRI", category: "imaging", documentDate: "2026-10-20", facility: "City Medical Center", doctor: "Dr. Ali M.",
    });
    expect(await getRecordForPatient(db, patientId, id!)).toMatchObject({ title: "Brain MRI", facility: "City Medical Center" });
    await deleteRecord(db, storage, patientId, id!);
    expect(storage.files.size).toBe(0);
    expect(await db.select().from(medicalRecord)).toEqual([]);
  });
});
