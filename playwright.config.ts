import { defineConfig, devices } from "@playwright/test";

const workers = process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4;

/**
 * Playwright config for Path E2E tests.
 *
 * `globalSetup` spins up an ephemeral Postgres container (`path-pw-db` on port
 * 5435, unless `PW_BASE_DATABASE_URL` is set) and runs a single `next build`;
 * `globalTeardown` removes the ephemeral container when tests finish.
 * Each worker runs against its own Postgres database (`path_test_<index>`)
 * and its own `next start` server on port `3100 + workerIndex` (managed by
 * `tests/helpers/db-fixture.ts`).
 * Set `PW_SKIP_BUILD=1` to skip `next build` when iterating locally on tests.
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/global-setup.ts",
  globalTeardown: "./tests/global-teardown.ts",
  fullyParallel: true,
  workers,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
