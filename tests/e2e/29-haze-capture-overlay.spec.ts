/**
 * Haze — Capture overlay + botón "Nuevo haze" (spec:
 * docs/haze/spec/haze-capture-overlay.md T26–T32, 1:1.
 *
 * Sesión 2 (2026-11-16): overlay siempre activo (haze nuevo o existente),
 * toda la app bajo el cristal, header bloqueado, Esc sin flush.
 * T29 y T33 eliminados — ver PLAN.md.
 */
import { test, expect } from "../helpers/db-fixture";
import { gotoHazeCapture, gotoHazeOverview, createHazeApi, getHazesApi } from "../helpers/haze";

const BASE = "http://localhost:3000";

const OVERLAY = '[data-testid="haze-capture-overlay"]';
const PLUS_BUTTON = 'button[aria-label="Nuevo haze"]';

test.describe("Haze — capture overlay + nuevo haze (R30–R42, T26–T32)", () => {
  // ── T26 ─────────────────────────────────────────────────────────────────
  test("T26: capture-overlay-always-on — haze nuevo: overlay presente, pointer-events auto, + disabled", async ({ page }) => {
    await gotoHazeCapture(page);

    // (a) editor pre-focalizado (haze-view.md T1).
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();

    // (b) overlay visible, bg-black/30, pointer-events: auto (R30, I6).
    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/bg-black\/30/);
    await expect(overlay).toHaveClass(/pointer-events-auto/);
    await expect(overlay).toHaveAttribute("aria-hidden", "true");

    // (c) "+" visible pero disabled (R32, R33).
    const plus = page.locator(PLUS_BUTTON);
    await expect(plus).toBeVisible();
    await expect(plus).toBeDisabled();
    await expect(plus).toHaveAttribute("aria-disabled", "true");
  });

  // ── T27 ─────────────────────────────────────────────────────────────────
  test("T27: capture-overlay-on-existing-haze — haze existente: overlay SÍ presente, + SÍ disabled", async ({ page }) => {
    const haze = await createHazeApi(BASE, "foo");
    await page.goto(`${BASE}/haze?haze=${haze.id}`);

    // (a) overlay presente en haze existente (R33: overlay siempre activo en Capture).
    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/pointer-events-auto/);

    // (b) "+" disabled en haze existente (R33: siempre disabled en Capture).
    const plus = page.locator(PLUS_BUTTON);
    await expect(plus).toBeVisible();
    await expect(plus).toBeDisabled();
    await expect(plus).toHaveAttribute("aria-disabled", "true");
  });

  // ── T28 ─────────────────────────────────────────────────────────────────
  test("T28: overview-plus-button-opens-new-haze — "+" interable en Overview → /haze", async ({ page }) => {
    await createHazeApi(BASE, "foo");
    await gotoHazeOverview(page);

    // "+" interactuable en Overview (R38).
    const plus = page.locator(PLUS_BUTTON);
    await expect(plus).toBeVisible();
    await expect(plus).toBeEnabled();

    await plus.click();
    await expect(page).toHaveURL(/\/haze$/);

    // Editor focalizado al llegar a Capture.
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeFocused();
  });

  // ── T30 ─────────────────────────────────────────────────────────────────
  test("T30: overlay-blocks-app-interaction — toda la app bloqueada, scroll preservado", async ({ page }) => {
    await createHazeApi(BASE, "haze alpha one");
    await createHazeApi(BASE, "haze beta two");

    // Pre-condición: scroll medible en Overview.
    await gotoHazeOverview(page);
    const scroller = page.locator("section.overflow-y-auto").first();
    await expect(scroller).toBeVisible();
    const scrollTopBefore = await scroller.evaluate((el) => {
      el.scrollTop = 100;
      return el.scrollTop;
    });

    // Navegar a Capture vía "+".
    await page.locator(PLUS_BUTTON).click();
    await expect(page).toHaveURL(/\/haze$/);

    // (a) overlay cubre la app completa (header + canvas) (R30).
    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/bg-black\/30/);

    // (b) click sobre una HazeCard visible bajo el overlay → URL invariante,
    // selección de Overview invariante, GET /api/hazes invariante (R30).
    const selectionBefore = await page.evaluate(() => sessionStorage.getItem("haze.overview.selection"));
    const urlBefore = page.url();
    const hazesBefore = JSON.stringify((await getHazesApi(BASE)).map((h) => ({ id: h.id, c: h.contentMdx })));

    const card = page.locator("[data-haze-id]", { hasText: "haze alpha one" }).first();
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    expect(cardBox, "la HazeCard debe ser visible bajo el overlay").not.toBeNull();
    await page.mouse.click(cardBox!.x + 10, cardBox!.y + 10);
    await page.waitForTimeout(300);

    expect(page.url()).toBe(urlBefore);
    const hazesAfter = JSON.stringify((await getHazesApi(BASE)).map((h) => ({ id: h.id, c: h.contentMdx })));
    expect(hazesAfter).toBe(hazesBefore);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("haze.overview.selection"))).toBe(selectionBefore);

    // (c) click en el FiltersBar → URL invariante, filtros invariante (R30).
    const filtersBefore = await page.evaluate(() => sessionStorage.getItem("haze.overview.filters"));
    const last24h = page.getByRole("button", { name: "Last 24h" });
    await expect(last24h).toBeVisible();
    const btnBox = await last24h.boundingBox();
    expect(btnBox, "el botón Last 24h debe ser visible bajo el overlay").not.toBeNull();
    await page.mouse.click(btnBox!.x + btnBox!.width / 2, btnBox!.y + btnBox!.height / 2);
    await page.waitForTimeout(300);
    expect(page.url()).toBe(urlBefore);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("haze.overview.filters"))).toBe(filtersBefore);

    // (d) click en el AppSwitcher → menú NO aparece, URL invariante (R41).
    const appSwitcher = page.getByRole("button", { name: "Cambiar de sub-app" });
    await expect(appSwitcher).toBeVisible();
    const appBox = await appSwitcher.boundingBox();
    expect(appBox, "AppSwitcher debe ser visible bajo el overlay").not.toBeNull();
    await page.mouse.click(appBox!.x + appBox!.width / 2, appBox!.y + appBox!.height / 2);
    await page.waitForTimeout(300);
    const menu = page.getByRole("menu");
    await expect(menu).toHaveCount(0);
    expect(page.url()).toBe(urlBefore);

    // (e) Esc → /haze/overview (R34, X31). Mover el focus fuera del editor
    // antes de presionar Esc (el editor lo maneja él solo).
    await page.locator("button[aria-label='Cambiar de sub-app']").focus();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/haze\/overview$/);

    // (f) scrollTop de Overview es el mismo (R37, haze-view.md R22).
    await expect(page.locator("section.overflow-y-auto").first()).toHaveJSProperty("scrollTop", scrollTopBefore);
  });

  // ── T31 ─────────────────────────────────────────────────────────────────
  test("T31: plus-button-independent-of-app-switcher — estructura DOM", async ({ page }) => {
    await gotoHazeCapture(page);

    const appSwitcher = page.getByRole("button", { name: "Cambiar de sub-app" });
    await expect(appSwitcher).toHaveText("Haze");

    const plus = page.locator(PLUS_BUTTON);
    // El "+" no está dentro del contenedor del AppSwitcher (div.relative).
    const outsideAppSwitcher = await plus.evaluate((el) => el.closest("div.relative") === null);
    expect(outsideAppSwitcher).toBe(true);
    // El botón del AppSwitcher no contiene el "+".
    const appButtonHtml = await appSwitcher.innerHTML();
    expect(appButtonHtml).not.toContain("Nuevo haze");
  });

  // ── T32 ─────────────────────────────────────────────────────────────────
  test("T32: overlay-with-dark-theme — dark mode aplicado", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await gotoHazeCapture(page);

    // Estilos dark aplicados (R40, haze-view.md T22).
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("main")).toHaveClass(/dark:bg-neutral-950/);

    // Overlay y card de haze visibles en dark mode.
    await expect(page.locator(OVERLAY)).toBeVisible();
    await expect(page.locator(".mdxeditor [contenteditable]")).toBeVisible();
  });
});
