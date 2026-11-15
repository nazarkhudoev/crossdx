import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * Points the app at the separate test database and brings its schema up to
 * date. Tests never touch the development database.
 */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgres://crossdx:crossdx@localhost:5433/crossdx_test";

  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: path.resolve(__dirname, "../drizzle") });
  } catch (error) {
    throw new Error(
      `Could not prepare the test database at ${url}. Start it with "docker compose up -d db-test". Cause: ${String(error)}`,
    );
  } finally {
    await pool.end();
  }
}
