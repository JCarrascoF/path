/**
 * Playwright global setup:
 * 1. Starts an ephemeral Postgres container (`path-pw-db` on port 5435)
 *    unless `PW_BASE_DATABASE_URL` is already set.
 * 2. Runs a single `next build` before workers start (unless `PW_SKIP_BUILD=1`).
 *
 * Per-worker database provisioning (`path_test_<workerIndex>`) and
 * standalone server lifecycle are handled by `tests/helpers/db-fixture.ts`.
 * Container cleanup runs in `tests/global-teardown.ts`.
 */
import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import path from "node:path";

import {
  DEFAULT_DATABASE_URL,
  EPHEMERAL_DATABASE_URL,
  EPHEMERAL_DB_CONTAINER,
  EPHEMERAL_DB_PORT,
  stopEphemeralDatabase,
  waitForDatabase,
} from "./helpers/db";

export default async function globalSetup(): Promise<void> {
  let startedEphemeral = false;

  if (!process.env.PW_BASE_DATABASE_URL) {
    console.log(
      `[globalSetup] starting ephemeral Postgres (${EPHEMERAL_DB_CONTAINER} on :${EPHEMERAL_DB_PORT})...`
    );
    stopEphemeralDatabase();
    execFileSync(
      "docker",
      [
        "run",
        "-d",
        "--rm",
        "--name",
        EPHEMERAL_DB_CONTAINER,
        "-e",
        "POSTGRES_USER=path",
        "-e",
        "POSTGRES_PASSWORD=path",
        "-e",
        "POSTGRES_DB=path",
        "-p",
        `${EPHEMERAL_DB_PORT}:5432`,
        "--tmpfs",
        "/var/lib/postgresql/data:rw,noexec,nosuid,size=512m",
        "postgres:16-alpine",
      ],
      { stdio: "pipe" }
    );
    startedEphemeral = true;
    process.env.PW_BASE_DATABASE_URL = EPHEMERAL_DATABASE_URL;
    process.env.PW_EPHEMERAL_DB_CONTAINER = EPHEMERAL_DB_CONTAINER;
  }

  process.env.DATABASE_URL ??=
    process.env.PW_BASE_DATABASE_URL ?? DEFAULT_DATABASE_URL;

  try {
    if (startedEphemeral) {
      await waitForDatabase(EPHEMERAL_DATABASE_URL);
    }

    const skipBuild =
      process.env.PW_SKIP_BUILD === "1" || process.env.PW_SKIP_BUILD === "true";

    if (skipBuild) {
      console.log("[globalSetup] PW_SKIP_BUILD is set — skipping `next build`");
      return;
    }

    const distDir = process.env.NEXT_DIST_DIR || ".next-test";
    console.log("[globalSetup] building Next.js production bundle...");
    execSync("npm run build", {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_DIST_DIR: distDir,
      },
    });

    // Next.js `output: "standalone"` does not copy `static/` or `public/` into
    // `<distDir>/standalone/`; mirror Dockerfile so the worker server serves assets.
    const standaloneDir = path.join(process.cwd(), distDir, "standalone");
    cpSync(
      path.join(process.cwd(), distDir, "static"),
      path.join(standaloneDir, distDir, "static"),
      { recursive: true, force: true }
    );
    if (existsSync(path.join(process.cwd(), "public"))) {
      cpSync(
        path.join(process.cwd(), "public"),
        path.join(standaloneDir, "public"),
        { recursive: true, force: true }
      );
    }
  } catch (err) {
    if (startedEphemeral) {
      stopEphemeralDatabase();
    }
    throw err;
  }
}
