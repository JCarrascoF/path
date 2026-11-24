/**
 * Playwright global setup: runs a single `next build` before workers start
 * (unless `PW_SKIP_BUILD=1` is set for fast local test iteration).
 *
 * Per-worker database provisioning (`ground_test_<workerIndex>`) and
 * `next start` server lifecycle are handled by `tests/helpers/db-fixture.ts`.
 */
import { execSync } from "node:child_process";

import { DEFAULT_DATABASE_URL } from "./helpers/db";

export default async function globalSetup(): Promise<void> {
  process.env.DATABASE_URL ??= DEFAULT_DATABASE_URL;

  const skipBuild =
    process.env.PW_SKIP_BUILD === "1" || process.env.PW_SKIP_BUILD === "true";

  if (skipBuild) {
    console.log("[globalSetup] PW_SKIP_BUILD is set — skipping `next build`");
    return;
  }

  console.log("[globalSetup] building Next.js production bundle...");
  execSync("npm run build", { stdio: "inherit" });
}
