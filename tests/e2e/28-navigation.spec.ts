/**
 * Navigation — E2E tests (spec: docs/product/spec/navigation.md T1–T6, 1:1).
 */
import { test, expect } from "../helpers/db-fixture";

const BASE = "http://localhost:3000";

/** Opens the app-switcher menu and returns its container. */
async function openAppMenu(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
  return page.getByRole("menu");
}

test.describe("Navigation — §1 first-level routing", () => {
  test("T1: root-redirect — / redirects to /haze", async ({ page }) => {
    // In dev, next/navigation renders a meta-refresh (200); the redirect target
    // must be /haze in any mode.
    const res = await page.request.get(`${BASE}/`);
    if (res.status() === 307) {
      expect(res.headers().location).toBe("/haze");
    } else {
      const body = await res.text();
      expect(body).toContain("/haze");
    }
    await page.goto(`${BASE}/`);
    await expect(page).toHaveURL(/\/haze$/);
  });

  test("T2: ground-route — /ground serves Ground header", async ({ page }) => {
    const res = await page.goto(`${BASE}/ground`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toHaveText("Ground");
  });

  test("T3: haze-route — /haze serves Haze header and focused editor", async ({ page }) => {
    const res = await page.goto(`${BASE}/haze`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Haze");
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeFocused();
  });

  test("T4: menu-haze→ground", async ({ page }) => {
    await page.goto(`${BASE}/haze`);
    const menu = await openAppMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Haze" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Ground" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "Ground" }).click();
    await expect(page).toHaveURL(/\/ground$/);
  });

  test("T5: menu-ground→haze", async ({ page }) => {
    await page.goto(`${BASE}/ground`);
    const menu = await openAppMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Haze" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Ground" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "Haze" }).click();
    await expect(page).toHaveURL(/\/haze$/);
  });

  // R4/T6: el menú debe listar Summit y navegar a /summit. En rojo hasta que
  // exista la sub-app (docs/product/spec/navigation.md §Pendiente).
  test("T6: menu-summit", async ({ page }) => {
    await page.goto(`${BASE}/haze`);
    const menu = await openAppMenu(page);
    await menu.getByRole("menuitem", { name: "Summit" }).click();
    await expect(page).toHaveURL(/\/summit$/);
  });
});
