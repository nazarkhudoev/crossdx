import type { DbExecutor } from "@/lib/db";
import { caseEvent } from "@/lib/db/schema";

export type CaseActor = "patient" | "team" | "specialist" | "payment" | "system";

/**
 * Records one business event on a request or its case (they share an id). Call it
 * inside the transaction that makes the change, so history and status never disagree.
 */
export async function recordCaseEvent(
  tx: DbExecutor,
  event: { requestId: string; type: string; from?: string | null; to?: string | null; actor: CaseActor; actorId?: string | null; note?: string | null },
): Promise<void> {
  await tx.insert(caseEvent).values({
    requestId: event.requestId,
    type: event.type,
    fromStatus: event.from ?? null,
    toStatus: event.to ?? null,
    actor: event.actor,
    actorId: event.actorId ?? null,
    note: event.note ?? null,
  });
}
