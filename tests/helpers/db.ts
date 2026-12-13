/**
 * DB lifecycle for E2E tests.
 *
 * By default `globalSetup` starts an ephemeral Postgres container (`path-pw-db`
 * on port 5435) and `globalTeardown` removes it. Set `PW_BASE_DATABASE_URL`
 * to target an existing Postgres instance instead.
 * Each Playwright worker gets its own isolated database (`path_test_<workerIndex>`)
 * with Prisma migrations applied once per worker, and each test wipes tables
 * via TRUNCATE (<10ms) before running.
 */
import { execFileSync } from "node:child_process";
import { Client } from "pg";

export const DEFAULT_DATABASE_URL =
  "postgresql://path:path@localhost:5432/path?schema=public";

export const EPHEMERAL_DB_CONTAINER = "path-pw-db";
export const EPHEMERAL_DB_PORT = 5435;
export const EPHEMERAL_DATABASE_URL =
  `postgresql://path:path@localhost:${EPHEMERAL_DB_PORT}/path?schema=public`;

const TRUNCATE_SQL = `TRUNCATE "documents" RESTART IDENTITY CASCADE; TRUNCATE "projects" RESTART IDENTITY CASCADE; TRUNCATE "hazes" RESTART IDENTITY CASCADE; TRUNCATE "haze_desks" RESTART IDENTITY CASCADE; TRUNCATE "tags" RESTART IDENTITY CASCADE; TRUNCATE "haze_tags" CASCADE; TRUNCATE "columns" RESTART IDENTITY CASCADE; TRUNCATE "saved_views" CASCADE;`;

/** Removes the ephemeral Playwright Postgres container if present. */
export function stopEphemeralDatabase(container = EPHEMERAL_DB_CONTAINER): void {
  try {
    execFileSync("docker", ["rm", "-f", container], { stdio: "ignore" });
  } catch {
    // Container already removed or Docker unavailable
  }
}

/** Polls Postgres until it accepts connections or throws on timeout. */
export async function waitForDatabase(
  connectionString: string,
  timeoutMs = 30_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const client = new Client({ connectionString });
    try {
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      return;
    } catch {
      try {
        await client.end();
      } catch {
        // Ignore cleanup errors on failed connect
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error(`Timed out waiting for Postgres at ${connectionString}`);
}

/** Returns the database URL for a given Playwright worker index. */
export function getWorkerDatabaseUrl(workerIndex: number): string {
  const base = process.env.PW_BASE_DATABASE_URL ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const url = new URL(base);
  url.pathname = `/path_test_${workerIndex}`;
  return url.toString();
}

/**
 * Ensures `path_test_<workerIndex>` exists and has all Prisma migrations
 * applied. Runs once per worker.
 */
export async function ensureWorkerDatabase(workerIndex: number): Promise<string> {
  const base = process.env.PW_BASE_DATABASE_URL ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const adminUrl = new URL(base);
  const dbName = `path_test_${workerIndex}`;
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

/** Seeds a HazeTag link with an explicit source, bypassing the auto-tag pipeline. */
export async function seedHazeTagSource(
  hazeId: string,
  tagId: string,
  source: "manual" | "auto",
  connectionString = process.env.DATABASE_URL
): Promise<void> {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query(
      `INSERT INTO haze_tags ("hazeId", "tagId", "source") VALUES ($1, $2, $3)`,
      [hazeId, tagId, source]
    );
  } finally {
    await client.end();
  }
}
