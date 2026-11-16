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
    // La suite corre contra un build de producción: `next dev` compila bajo
    // demanda y puede resetear la conexión a mitad de un test (fallos
    // aleatorios de `ERR_CONNECTION_RESET`), no por comportamiento de la app.
    command: "npm run build && npm run start",
    url: "http://localhost:3000",
    // No se reutiliza un servidor existente: si el contenedor de desarrollo
    // sigue en :3000, el test fallaría contra dev en vez de este build.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
