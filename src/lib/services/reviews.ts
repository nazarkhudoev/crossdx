import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { caseAssignment, caseTable } from "@/lib/db/schema";
import { encodeGreyPng } from "@/lib/files/png";
import type { FileStorage } from "@/lib/storage";
import { askPatient, startAssignment, submitOpinion } from "./case-workflow";
import { DomainError, NotFoundError } from "./errors";

/*
 * Development only. There is no specialist sign-in yet, so these stand in for
 * the specialists: they write example opinions so the rest of the flow can be tried.
 */

/** A small grey "scan" picture, so example opinions have an image to show. */
export function samplePng(size = 320, seed = 1): Uint8Array {
  const pixels = new Uint8Array(size * size);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, (y - c) * 1.2) / c;
      const ring = Math.abs(Math.sin(d * (6 + seed) + seed)) * 40;
      pixels[y * size + x] = d > 0.95 ? 8 : Math.max(0, Math.min(255, Math.round(200 - d * 140 + ring)));
    }
  }
  return encodeGreyPng(size, size, pixels);
}

export const EXAMPLE_TEXT =
  "This is an example opinion written for development. A real opinion from the specialist will appear here once the specialist side of CrossDx is built.";

/** Every specialist still working on the case writes an example opinion; one of them asks the patient a question. */
export async function createExampleOpinions(db: Database, storage: FileStorage, caseId: string): Promise<void> {
  const [current] = await db.select({ status: caseTable.status }).from(caseTable).where(eq(caseTable.id, caseId)).limit(1);
  if (!current) throw new NotFoundError("Case");
  if (current.status !== "under_review") throw new DomainError("Start the review first");
  const pending = await db
    .select()
    .from(caseAssignment)
    .where(and(eq(caseAssignment.caseId, caseId), inArray(caseAssignment.status, ["assigned", "reviewing"])))
    .orderBy(caseAssignment.position);
  if (pending.length === 0) throw new DomainError("Every specialist has already submitted or declined");

  const asker = pending.find((a) => a.kind === "clinical") ?? pending[0];
  if (asker) await askPatient(db, { caseId, expertId: asker.expertId, question: "When did your symptoms first start, and have they changed since?" });
  for (const [index, assignment] of pending.entries()) {
    await startAssignment(db, assignment.id);
    await submitOpinion(db, storage, {
      assignmentId: assignment.id,
      summary: EXAMPLE_TEXT,
      notes: EXAMPLE_TEXT,
      images:
        assignment.kind === "radiology"
          ? [
              { title: "Axial view", findings: EXAMPLE_TEXT, png: samplePng(320, 1 + index) },
              { title: "Sagittal view", findings: EXAMPLE_TEXT, png: samplePng(320, 3 + index) },
            ]
          : undefined,
    });
  }
}
