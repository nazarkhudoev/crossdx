import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { activity, share, shareRecord } from "@/lib/db/schema";
import { getShareForPatient, listShares, listSharesForRecord, shareMetrics } from "@/lib/queries/shares";
import { DomainError, NotFoundError } from "@/lib/services/errors";
import { createProfile } from "@/lib/services/patients";
import { deleteRecord, uploadRecords } from "@/lib/services/records";
import { createShare, revokeShare } from "@/lib/services/shares";
import { createUser, MemoryStorage, PDF_BYTES, resetDatabase } from "../helpers";

describe("sharing", () => {
  let patientId: string;
  let recordIds: string[];
  const storage = new MemoryStorage();
  const now = new Date("2026-11-01T09:00:00Z");

  beforeEach(async () => {
    await resetDatabase();
    patientId = await createUser();
    recordIds = await uploadRecords(db, storage, {
      patientId, category: "imaging", notes: null,
      files: ["a.pdf", "b.pdf", "c.pdf"].map((name) => ({ name, declaredType: "application/pdf", bytes: PDF_BYTES })),
    });
  });

  const input = (ids: string[]) => ({ recipientName: "Dr. Wei Chen", recipientEmail: null, durationDays: 7, recordIds: ids });

  it("creates a share with its records and expiry", async () => {
    const id = await createShare(db, patientId, input(recordIds), now);
    const detail = await getShareForPatient(db, patientId, id, now);
    expect(detail).toMatchObject({ recipientName: "Dr. Wei Chen", status: "active" });
    expect(detail!.expiresAt.toISOString()).toBe("2026-11-08T09:00:00.000Z");
    expect(detail!.records.length).toBe(3);
    expect(shareMetrics(await listShares(db, patientId, now))).toEqual({ activeShares: 1, recordsShared: 3, totalRecipients: 1 });
  });

  it("refuses to share records the patient does not own, and writes nothing", async () => {
    const stranger = await createUser();
    await expect(createShare(db, stranger, input(recordIds), now)).rejects.toThrow(DomainError);
    expect(await db.select().from(share)).toEqual([]);
    expect(await db.select().from(shareRecord)).toEqual([]);
    expect(await db.select().from(activity).where(eq(activity.patientId, stranger))).toEqual([]);
  });

  it("revokes an active share once; expired and revoked shares stay as they are", async () => {
    const id = await createShare(db, patientId, input(recordIds), now);
    const stranger = await createUser();
    await expect(revokeShare(db, stranger, id, now)).rejects.toThrow(NotFoundError);

    await revokeShare(db, patientId, id, now);
    expect((await listShares(db, patientId, now))[0]!.status).toBe("revoked");
    await expect(revokeShare(db, patientId, id, now)).rejects.toThrow(DomainError);

    const second = await createShare(db, patientId, input(recordIds.slice(0, 1)), now);
    const afterExpiry = new Date("2026-12-01T00:00:00Z");
    expect((await getShareForPatient(db, patientId, second, afterExpiry))!.status).toBe("expired");
    await expect(revokeShare(db, patientId, second, afterExpiry)).rejects.toThrow(DomainError);
  });

  it("drops a deleted record from its shares", async () => {
    const id = await createShare(db, patientId, input(recordIds), now);
    expect((await listSharesForRecord(db, patientId, recordIds[0]!, now))[0]).toMatchObject({ recordCount: 3 });
    await deleteRecord(db, storage, patientId, recordIds[0]!);
    expect((await getShareForPatient(db, patientId, id, now))!.records.length).toBe(2);
  });

  it("creates a profile once", async () => {
    const profile = { firstName: "Amina", lastName: "Rahmonova", dateOfBirth: "1994-03-14", gender: "female" as const, preferredLanguage: "Tajik" as const };
    await createProfile(db, patientId, profile);
    await expect(createProfile(db, patientId, profile)).rejects.toThrow(DomainError);
  });
});
