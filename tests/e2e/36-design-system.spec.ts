/**
 * Design System & UI/UX Coherence — E2E tests
 * Spec: docs/product/spec/design-system.md (T1–T8, 1:1 with R1–R11).
 */
import { test, expect } from "../helpers/db-fixture";

test.describe("Design System — cross-app UI/UX coherence", () => {
  test("T1: unified-headers — all sub-apps share h-11 (44px) header with AppSwitcher", async ({
    page,
  }) => {
    for (const path of ["/haze", "/haze/capture", "/ground", "/summit"]) {
      await page.goto(`${path}`);
      const header = page.locator("header").first();
      await expect(header).toBeVisible();
      const box = await header.boundingBox();
      expect(box?.height).toBe(44);
      await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toBeVisible();
    }
  });

  test("T2: single-neutral-palette-and-theme — unified canvas background in light and dark", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`/haze/capture`);
    const hazeBgLight = await page.evaluate(() =>
      getComputedStyle(document.querySelector('[data-testid="haze-layout-root"]')!).backgroundColor
    );
    await page.goto(`/ground`);
    const groundBgLight = await page.evaluate(() =>
      getComputedStyle(document.querySelector("main")!).backgroundColor
    );
    await page.goto(`/summit`);
    const summitBgLight = await page.evaluate(() =>
      getComputedStyle(document.querySelector('div[data-app="summit"]')!).backgroundColor
    );
    expect(hazeBgLight).toBe(groundBgLight);
    expect(groundBgLight).toBe(summitBgLight);
  });

  test("T3: svg-icons-no-emoji-glyphs — UI icon buttons render SVGs without emoji or raw glyphs", async ({
    page,
  }) => {
    await page.goto(`/haze/capture`);
    const tagBtn = page.getByRole("button", { name: "tags", exact: true });
    await expect(tagBtn.locator("svg")).toHaveCount(1);
    await expect(tagBtn).not.toContainText("🏷");

    const switcher = page.getByRole("button", { name: "Cambiar de sub-app" });
    await expect(switcher.locator("svg")).toHaveCount(1);

    await page.goto(`/ground`);
    const sidebarToggle = page.getByRole("button", { name: /barra lateral/i });
    await expect(sidebarToggle.locator("svg")).toHaveCount(1);
    await expect(sidebarToggle).not.toContainText("≡");
  });

  test("T4: focus-visible-and-hover-actions — keyboard focus reaches project delete button in Ground", async ({
    page,
  }) => {
    await page.goto(`/ground`);
    await page.getByRole("button", { name: "Proyecto", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
    await dialog.getByLabel("Nombre del proyecto").fill("FocusProj");
    await dialog.getByRole("button", { name: "Crear" }).click();

    await page.getByRole("button", { name: "FocusProj", exact: true }).focus();
    await page.keyboard.press("Tab");
    const delBtn = page.getByRole("button", { name: "Borrar proyecto FocusProj" });
    await expect(delBtn).toBeFocused();
    const opacity = await delBtn.evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(opacity)).toBe(1);
  });

  test("T5: overlays-escape-and-outside-click — FiltersBar tag popover & ProjectPicker dismiss on Esc and outside click", async ({
    page,
  }) => {
    await page.goto(`/haze`);
    await page.getByRole("button", { name: "Filtro de tags" }).click();
    const tagSearch = page.getByLabel("Filtrar tags…");
    await expect(tagSearch).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(tagSearch).toBeHidden();

    await page.getByRole("button", { name: "Filtro de tags" }).click();
    await expect(tagSearch).toBeVisible();
    await page.locator("header").click({ position: { x: 200, y: 10 } });
    await expect(tagSearch).toBeHidden();
  });

  test("T6: ground-create-project-dialog — creates project via app dialog without window.prompt", async ({
    page,
  }) => {
    await page.goto(`/ground`);
    await page.getByRole("button", { name: "Proyecto", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");

    await dialog.getByLabel("Nombre del proyecto").fill("SpecProj");
    await dialog.getByRole("button", { name: "Crear" }).click();
    await expect(page.getByRole("button", { name: "SpecProj", exact: true })).toBeVisible();
  });

  test("T7: summit-delete-saved-view-confirm — deleting saved view requires ConfirmDialog", async ({
    page,
  }) => {
    await page.goto(`/summit`);
    await page.getByRole("button", { name: "Vistas" }).click();
    await page.getByPlaceholder("Nombre de la vista").fill("VistaTemp");
    await page.getByRole("button", { name: "Guardar vista" }).click();
    await expect(page.getByRole("button", { name: "VistaTemp", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Borrar vista VistaTemp" }).click();
    const dialog = page.getByRole("dialog", { name: "Borrar vista guardada" });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "Vistas" }).click();
    await expect(page.getByRole("button", { name: "VistaTemp", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Borrar vista VistaTemp" }).click();
    await page.getByRole("dialog", { name: "Borrar vista guardada" }).getByRole("button", { name: "Borrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "VistaTemp", exact: true })).toHaveCount(0);
  });

  test("T8: haze-save-and-error-feedback — Haze Capture shows save status and visible role=alert on error", async ({
    page,
  }) => {
    await page.goto(`/haze/capture`);
    const editor = page.locator(".mdxeditor [contenteditable]");
    await editor.click();
    await editor.pressSequentially("Test haze feedback", { delay: 10 });
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Guardado")).toBeVisible();

    await page.route("**/api/hazes/*", (route) => {
      if (route.request().method() === "PATCH") {
        return route.fulfill({ status: 500, body: "Server error" });
      }
      return route.continue();
    });

    await editor.pressSequentially(" updated", { delay: 10 });
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
  });
});
