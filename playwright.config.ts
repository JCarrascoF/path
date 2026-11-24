import { defineConfig, devices } from "@playwright/test";

const workers = process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 4;

/**
 * Playwright config for Ground E2E tests.
 *
 * Each worker runs against its own Postgres database (`ground_test_<index>`)
 * and its own `next start` server on port `3100 + workerIndex` (managed by
 * `tests/helpers/db-fixture.ts`), after a single `next build` in `globalSetup`.
 * Set `PW_SKIP_BUILD=1` to skip `next build` when iterating locally on tests.
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/global-setup.ts",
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
