import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * Brings the separate test database's schema up to date before the tests run.
 * Tests never touch the development database (see vitest.config.mts).
 * Unit tests need no database, so an unreachable one is a warning, not a stop.
 */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://crossdx:crossdx@localhost:5433/crossdx_test";
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: path.resolve(__dirname, "../drizzle") });
  } catch (error) {
    console.warn(
      `\nTest database not available at ${url}; integration tests will fail.\n` +
        `Start it with "docker compose up -d db-test". Cause: ${String(error)}\n`,
    );
  } finally {
    await pool.end().catch(() => {});
  }
}
