import { and, count, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { medicalRecord, share, shareRecord } from "@/lib/db/schema";
import { shareStatus, type ShareStatus } from "@/lib/domain/shares";

export type ShareSummary = {
  id: string;
  recipientName: string;
  recipientEmail: string | null;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  lastAccessedAt: Date | null;
  recordCount: number;
  status: ShareStatus;
};

export async function listShares(db: Database, patientId: string, now: Date = new Date()): Promise<ShareSummary[]> {
  const rows = await db
    .select({
      id: share.id,
      recipientName: share.recipientName,
      recipientEmail: share.recipientEmail,
      createdAt: share.createdAt,
      expiresAt: share.expiresAt,
      revokedAt: share.revokedAt,
      lastAccessedAt: share.lastAccessedAt,
      recordCount: count(shareRecord.recordId),
    })
    .from(share)
    .leftJoin(shareRecord, eq(shareRecord.shareId, share.id))
    .where(eq(share.patientId, patientId))
    .groupBy(share.id)
    .orderBy(desc(share.createdAt));
  return rows.map((row) => ({ ...row, status: shareStatus(row, now) }));
}

export type ShareMetrics = { activeShares: number; recordsShared: number; totalRecipients: number };

export function shareMetrics(shares: ShareSummary[]): ShareMetrics {
  const active = shares.filter((s) => s.status === "active");
  return {
    activeShares: active.length,
    recordsShared: active.reduce((sum, s) => sum + s.recordCount, 0),
    totalRecipients: new Set(shares.map((s) => s.recipientName.trim().toLowerCase())).size,
  };
}

/** One share with the titles of its records, for the owner only. */
export async function getShareForPatient(db: Database, patientId: string, shareId: string, now: Date = new Date()) {
  if (!/^[0-9a-f-]{36}$/i.test(shareId)) return null;
  const [row] = await db
    .select()
    .from(share)
    .where(and(eq(share.id, shareId), eq(share.patientId, patientId)))
    .limit(1);
  if (!row) return null;
  const records = await db
    .select({ id: medicalRecord.id, title: medicalRecord.title, category: medicalRecord.category })
    .from(shareRecord)
    .innerJoin(medicalRecord, eq(medicalRecord.id, shareRecord.recordId))
    .where(eq(shareRecord.shareId, shareId))
    .orderBy(medicalRecord.title);
  return { ...row, status: shareStatus(row, now), records };
}

/** Shares that include a given record (the record page's "Shared with" card). */
export async function listSharesForRecord(db: Database, patientId: string, recordId: string, now: Date = new Date()) {
  const rows = await db
    .select({
      id: share.id,
      recipientName: share.recipientName,
      expiresAt: share.expiresAt,
      revokedAt: share.revokedAt,
      recordCount: sql<number>`(select count(*)::int from ${shareRecord} sr where sr.share_id = ${share.id})`,
    })
    .from(share)
    .innerJoin(shareRecord, eq(shareRecord.shareId, share.id))
    .where(and(eq(share.patientId, patientId), eq(shareRecord.recordId, recordId)))
    .orderBy(desc(share.createdAt));
  return rows.map((row) => ({ ...row, status: shareStatus(row, now) })).filter((row) => row.status === "active");
}
