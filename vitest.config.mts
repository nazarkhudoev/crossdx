import path from "node:path";
import { defineConfig } from "vitest/config";

// Tests always run against the separate test database, even when
// DATABASE_URL points at the development database (as it does in Docker).
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "postgres://crossdx:crossdx@localhost:5433/crossdx_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    env: { DATABASE_URL: testDatabaseUrl, TEST_DATABASE_URL: testDatabaseUrl },
    // Integration tests share one database, so files run one at a time.
    fileParallelism: false,
  },
});
