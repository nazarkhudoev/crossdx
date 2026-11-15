import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** A database handle or an open transaction; services accept either. */
export type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { crossdxPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  return new Pool({ connectionString, max: 10 });
}

// One pool per process, kept across hot reloads in development.
const pool = globalForDb.crossdxPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.crossdxPool = pool;

export const db: Database = drizzle(pool, { schema });
export { pool, schema };
