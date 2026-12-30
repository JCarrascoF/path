import { expect, startExtraWorkerServer, test } from "../helpers/db-fixture";
import pkg from "../../package.json";

/**
 * E2E — Path Settings & i18n (docs/product/spec/settings-i18n.md)
 * 1:1 with T1–T7.
 */
test.describe("settings-i18n", () => {
  test("T1: open-settings-modal from topbar settings button and close with Esc", async ({ page }) => {
    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();

    const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/ground/);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("T2: switch-locale-runtime between es and en without reload", async ({ page }) => {
    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();

    await page.getByLabel("Idioma").selectOption("en");
    await expect(page.getByRole("dialog", { name: "Path Settings" })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("button", { name: "Switch sub-app" })).toBeVisible();
    await page.goto("/haze/capture");
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add to Ground" })).toBeVisible();

    await page.goto("/summit");
    await expect(page.getByRole("region", { name: "Board filters" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New column" })).toBeVisible();
  });

  test("T8: general-max-attachment-mb-ui persists the General control on blur", async ({ page }) => {
    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-general").click();

    const input = page.getByTestId("settings-max-attachment-mb");
    await expect(input).toBeEnabled();
    await input.fill("42");
    await input.blur();

    await expect.poll(async () => {
      const res = await page.request.get("/api/auto-tag/config");
      const cfg = (await res.json()) as { maxAttachmentMb?: number };
      return cfg.maxAttachmentMb;
    }).toBe(42);

    // Value persists after reopening the modal
    await page.keyboard.press("Escape");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-general").click();
    await expect(page.getByTestId("settings-max-attachment-mb")).toHaveValue("42");

    // Cleanup: reset persisted overrides so later suites see defaults
    await page.request.delete("/api/auto-tag/config");
  });

  test("T9: general-max-attachment-mb-env-locked disables the General control when MAX_ATTACHMENT_SIZE_MB is set", async ({
    page,
  }, testInfo) => {
    const extra = await startExtraWorkerServer(3600 + testInfo.workerIndex, {
      MAX_ATTACHMENT_SIZE_MB: "40",
    });
    try {
      await page.goto(`${extra.baseURL}/ground`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-general").click();

      const input = page.getByTestId("settings-max-attachment-mb");
      await expect(input).toBeDisabled();
      await expect(input).toHaveValue("40");
      await expect(page.getByText("Definido en .env")).toHaveCount(1);
    } finally {
      await extra.stop();
    }
  });

  test("T3: locale-persists-reload keeps selected language", async ({ page }) => {
    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByLabel("Idioma").selectOption("en");
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(page.getByRole("button", { name: "Switch sub-app" })).toBeVisible();
  });

  test("T4: settings-theme-sync updates html.dark without header toggle", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ground");
    await expect(page.getByTestId("theme-toggle")).toHaveCount(0);
    await page.getByTestId("topbar-settings-btn").click();

    const themeSelect = page.getByLabel("Tema", { exact: true });
    await expect(themeSelect.locator("option", { hasText: "Sistema" })).toHaveCount(1);
    await expect(themeSelect.locator("option", { hasText: "Claro" })).toHaveCount(1);
    await expect(themeSelect.locator("option", { hasText: "Oscuro" })).toHaveCount(1);

    await themeSelect.selectOption("dark");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("T5: logo-in-settings-and-switcher shows path logo in both surfaces", async ({ page }) => {
    await page.goto("/ground");

    // AppSwitcher trigger: decorative 28px logo to the left of the label
    const trigger = page.getByRole("button", { name: "Cambiar de sub-app" });
    await expect(trigger.locator('img[src="/logo.png"][alt=""]')).toHaveCount(1);

    // Settings modal header: 48px logo with alt="Path"
    await page.getByTestId("topbar-settings-btn").click();
    const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
    await expect(dialog.locator('img[src="/logo.png"][alt="Path"]')).toHaveCount(1);
  });

  test.describe("version-and-update-check", () => {
    test.use({ serviceWorkers: "block" });

    test("T6: version-and-update-check shows current version and detects server update", async ({
      page,
    }) => {
      await page.goto("/ground");
      await page.getByTestId("topbar-settings-btn").click();

      const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
      await expect(dialog.getByTestId("settings-app-version")).toHaveText(`v${pkg.version}`);
      await expect(dialog.getByText("Actualizada")).toBeVisible();

      await page.route("**/api/health", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "Cache-Control": "no-store" },
          body: JSON.stringify({ ok: true, db: "connected", version: "99.0.0" }),
        })
      );

      await dialog.getByRole("button", { name: "Comprobar actualización" }).click();
      await expect(dialog.getByText("Nueva versión (v99.0.0)")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Actualizar" })).toBeVisible();
    });

    test("T7: version-check-error shows discrete error state when health check fails", async ({
      page,
    }) => {
      await page.goto("/ground");
      await page.getByTestId("topbar-settings-btn").click();

      const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });

      await page.route("**/api/health", (route) => route.fulfill({ status: 500, body: "{}" }));

      await dialog.getByRole("button", { name: "Comprobar actualización" }).click();
      await expect(dialog.getByText("No se pudo comprobar")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Comprobar actualización" })).toBeVisible();
    });
  });
});
