/**
 * DB lifecycle for E2E tests.
 *
 * The Postgres instance is provided by `docker compose up db` (same as the
 * dev stack). We don't manage the container here — only wipe the tables so
 * each run starts from a known-empty state (migrations stay applied).
 *
 * Uses the `pg` driver directly to avoid spawning `npx prisma db execute`
 * (which costs ~2s per invocation). A TRUNCATE via raw SQL takes <10ms.
 */
import { Client } from "pg";

const SQL = `TRUNCATE "documents" RESTART IDENTITY CASCADE; TRUNCATE "projects" RESTART IDENTITY CASCADE; TRUNCATE "hazes" RESTART IDENTITY CASCADE; TRUNCATE "tags" RESTART IDENTITY CASCADE; TRUNCATE "haze_tags" CASCADE; TRUNCATE "columns" RESTART IDENTITY CASCADE; TRUNCATE "saved_views" CASCADE;`;

/** Wipes all rows so every test run starts from an empty database. */
export async function resetDatabase(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query(SQL);
    console.log("[db] database reset (empty)");
  } finally {
    await client.end();
  }
}
