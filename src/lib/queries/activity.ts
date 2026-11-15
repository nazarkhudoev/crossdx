import { desc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { activity } from "@/lib/db/schema";

export async function listActivity(db: Database, patientId: string, limit = 100) {
  return db
    .select()
    .from(activity)
    .where(eq(activity.patientId, patientId))
    .orderBy(desc(activity.createdAt))
    .limit(limit);
}
