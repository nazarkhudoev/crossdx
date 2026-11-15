import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { medicalRecord, share, shareRecord } from "@/lib/db/schema";
import { canTransitionShare, shareStatus } from "@/lib/domain/shares";
import type { CreateShareInput } from "@/lib/validation";
import { recordActivity } from "./activity";
import { DomainError, NotFoundError } from "./errors";

export async function createShare(
  db: Database,
  patientId: string,
  input: CreateShareInput,
  now: Date = new Date(),
): Promise<string> {
  const recordIds = [...new Set(input.recordIds)];
  return db.transaction(async (tx) => {
    // A patient can only share records they own.
    const owned = await tx
      .select({ id: medicalRecord.id })
      .from(medicalRecord)
      .where(and(eq(medicalRecord.patientId, patientId), inArray(medicalRecord.id, recordIds)));
    if (owned.length !== recordIds.length) throw new DomainError("Some selected records could not be found");

    const expiresAt = new Date(now.getTime() + input.durationDays * 86_400_000);
    const [created] = await tx
      .insert(share)
      .values({
        patientId,
        recipientName: input.recipientName,
        recipientEmail: input.recipientEmail,
        expiresAt,
        createdAt: now,
      })
      .returning({ id: share.id });
    if (!created) throw new Error("Share was not created");

    await tx.insert(shareRecord).values(recordIds.map((recordId) => ({ shareId: created.id, recordId })));
    await recordActivity(tx, {
      patientId,
      type: "share.created",
      summary: `Shared ${recordIds.length} ${recordIds.length === 1 ? "record" : "records"} with ${input.recipientName}`,
      metadata: { shareId: created.id },
    });
    return created.id;
  });
}

export async function revokeShare(
  db: Database,
  patientId: string,
  shareId: string,
  now: Date = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(share)
      .where(and(eq(share.id, shareId), eq(share.patientId, patientId)))
      .for("update")
      .limit(1);
    if (!current) throw new NotFoundError("Share");
    if (!canTransitionShare(shareStatus(current, now), "revoked")) {
      throw new DomainError("Only active shares can be revoked");
    }
    await tx.update(share).set({ revokedAt: now }).where(eq(share.id, shareId));
    await recordActivity(tx, {
      patientId,
      type: "share.revoked",
      summary: `Revoked ${current.recipientName}'s access`,
      metadata: { shareId },
    });
  });
}
