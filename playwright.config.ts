import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for Ground E2E tests.
 *
 * Requires the dev stack running: `docker compose up -d db dev-app`
 * (app on :3000, Postgres on :5432, DATABASE_URL from .env).
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // El servidor de desarrollo compila bajo demanda: en la suite completa
  // (~4 min) una navegación puede tardar más que los 30 s por defecto y el
  // test falla por timeout, no por comportamiento.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npx next dev -H 0.0.0.0 -p 3000",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
