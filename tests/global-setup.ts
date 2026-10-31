/**
 * Playwright global setup: ensures a clean database state for the test run.
 *
 * Strategy:
 *  - Read DATABASE_URL from .env (the Postgres managed by docker-compose).
 *  - Run `prisma migrate reset --force --skip-seed` to apply migrations
 *    and leave the database empty. This gives every test run a known,
 *    empty starting state, which is what the spec assumes.
 *
 * This runs in the main process before any worker, so the DB is reset
 * exactly once per `npx playwright test` invocation.
 */
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { resetDatabase } from "./helpers/db";

// DATABASE_URL del stack docker (dev: Postgres en localhost:5432).
process.env.DATABASE_URL ??=
  "postgresql://ground:ground@localhost:5432/ground?schema=public";

export default async function globalSetup(): Promise<void> {
  await resetDatabase();
}
