/**
 * DB lifecycle for E2E tests.
 *
 * The Postgres instance is provided by `docker compose up db` (same as the
 * dev stack). Each Playwright worker gets its own isolated database
 * (`ground_test_<workerIndex>`) with Prisma migrations applied once per worker,
 * and each test wipes tables via TRUNCATE (<10ms) before running.
 */
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const DEFAULT_DATABASE_URL =
  "postgresql://ground:ground@localhost:5432/ground?schema=public";

const TRUNCATE_SQL = `TRUNCATE "documents" RESTART IDENTITY CASCADE; TRUNCATE "projects" RESTART IDENTITY CASCADE; TRUNCATE "hazes" RESTART IDENTITY CASCADE; TRUNCATE "tags" RESTART IDENTITY CASCADE; TRUNCATE "haze_tags" CASCADE; TRUNCATE "columns" RESTART IDENTITY CASCADE; TRUNCATE "saved_views" CASCADE;`;

/** Returns the database URL for a given Playwright worker index. */
export function getWorkerDatabaseUrl(workerIndex: number): string {
  const base = process.env.PW_BASE_DATABASE_URL ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const url = new URL(base);
  url.pathname = `/ground_test_${workerIndex}`;
  return url.toString();
}

/**
 * Ensures `ground_test_<workerIndex>` exists and has all Prisma migrations
 * applied. Runs once per worker.
 */
export async function ensureWorkerDatabase(workerIndex: number): Promise<string> {
  const base = process.env.PW_BASE_DATABASE_URL ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const adminUrl = new URL(base);
  const dbName = `ground_test_${workerIndex}`;
  adminUrl.pathname = "/postgres";

  const client = new Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
    const res = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [dbName]
    );
    if (res.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await client.end();
  }

  const workerDbUrl = getWorkerDatabaseUrl(workerIndex);
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: workerDbUrl },
    stdio: "pipe",
  });

  return workerDbUrl;
}

/** Wipes all rows so every test run starts from an empty database. */
export async function resetDatabase(
  connectionString = process.env.DATABASE_URL
): Promise<void> {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query(TRUNCATE_SQL);
  } finally {
    await client.end();
  }
}
