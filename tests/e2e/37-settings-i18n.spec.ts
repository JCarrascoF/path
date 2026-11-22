import { expect, test } from "@playwright/test";

/**
 * E2E — Path Settings & i18n (docs/product/spec/settings-i18n.md)
 * 1:1 with T1–T4.
 */
test.describe("settings-i18n", () => {
  test("T1: open-settings-modal from AppSwitcher and close with Esc", async ({ page }) => {
    await page.goto("/ground");
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();

    const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/ground/);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("T2: switch-locale-runtime between es and en without reload", async ({ page }) => {
    await page.goto("/ground");
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();

    await page.getByLabel("Idioma").selectOption("en");
    await expect(page.getByRole("dialog", { name: "Path Settings" })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("button", { name: "Switch sub-app" })).toBeVisible();
    await page.goto("/haze");
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  });

  test("T3: locale-persists-reload keeps selected language", async ({ page }) => {
    await page.goto("/ground");
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();
    await page.getByLabel("Idioma").selectOption("en");
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(page.getByRole("button", { name: "Switch sub-app" })).toBeVisible();
  });

  test("T4: settings-theme-sync updates html.dark and header toggle", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ground");
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();

    await page.getByLabel("Tema", { exact: true }).selectOption("dark");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("data-theme-pref", "dark");
  });
});
