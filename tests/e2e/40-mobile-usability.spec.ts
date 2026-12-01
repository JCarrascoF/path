/**
 * Mobile Usability, PWA & Touch Navigation — E2E tests
 * Spec: docs/product/spec/mobile-usability.md (T1–T11, 1:1).
 */
import { expect, test } from "../helpers/db-fixture";
import { createDoc, createProject, getBaseUrl } from "../helpers/api";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
}

async function swipeHeader(
  page: import("@playwright/test").Page,
  direction: "left" | "right"
) {
  await page.evaluate((dir) => {
    const header = document.querySelector("header");
    if (!header) throw new Error("No <header> found");
    const rect = header.getBoundingClientRect();
    const startX = dir === "left" ? rect.left + rect.width * 0.75 : rect.left + rect.width * 0.25;
    const endX = dir === "left" ? rect.left + rect.width * 0.25 : rect.left + rect.width * 0.75;
    const y = rect.top + rect.height / 2;

    const mkTouch = (x: number) =>
      new Touch({
        identifier: 1,
        target: header,
        clientX: x,
        clientY: y,
      });

    header.dispatchEvent(
      new TouchEvent("touchstart", {
        bubbles: true,
        cancelable: true,
        touches: [mkTouch(startX)],
        changedTouches: [mkTouch(startX)],
      })
    );
    header.dispatchEvent(
      new TouchEvent("touchend", {
        bubbles: true,
        cancelable: true,
        touches: [],
        changedTouches: [mkTouch(endX)],
      })
    );
  }, direction);
}

test.describe("mobile-usability", () => {
  test("T1: mobile-no-overflow-all-subapps", async ({ page }) => {
    const cases: Array<{ path: string; app: string }> = [
      { path: "/haze", app: "haze" },
      { path: "/haze/overview", app: "haze" },
      { path: "/ground", app: "ground" },
      { path: "/summit", app: "summit" },
    ];
    for (const { path, app } of cases) {
      await page.goto(`${getBaseUrl()}${path}`);
      await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toBeVisible();
      await expect(page.getByRole("button", { name: /Cambiar tema|Tema:/ })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expect(page.locator("html")).toHaveAttribute("data-app", app);
      const topbarCheck = await page.evaluate(() => {
        const header = document.querySelector("header.topbar-safe");
        if (!header) return null;
        const hs = getComputedStyle(header);
        const rs = getComputedStyle(document.documentElement);
        return {
          position: hs.position,
          top: hs.top,
          headerBg: hs.backgroundColor,
          rootBg: rs.backgroundColor,
        };
      });
      expect(topbarCheck).not.toBeNull();
      expect(topbarCheck?.position).toBe("fixed");
      expect(topbarCheck?.top).toBe("0px");
      expect(topbarCheck?.rootBg).toBe(topbarCheck?.headerBg);
    }
  });

  test("T2: mobile-ground-drawer-and-edit", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const project = await createProject(baseUrl, "Mobile Project");
    const doc = await createDoc(baseUrl, project.id, "Mobile Doc");

    await page.goto(`${getBaseUrl()}/ground`);
    const toggleBtn = page.getByRole("button", { name: /barra lateral/i });
    await expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "Cambiar modo de editor" })).toBeHidden();

    await toggleBtn.tap();
    await expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("ground-sidebar-backdrop")).toBeVisible();

    await page.locator(`button[title="${doc.title}"]`).tap();
    await expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(`input[value="${doc.title}"]`).or(page.locator("input[placeholder]").first())).toBeVisible();

    // Creating a new doc from the mobile drawer also closes it and focuses the title.
    await toggleBtn.tap();
    await expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Nuevo documento" }).tap();
    await expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByPlaceholder("Título", { exact: true })).toBeFocused();
    await expectNoHorizontalOverflow(page);
  });

  test("T3: mobile-haze-overview-batch", async ({ page }) => {
    const baseUrl = getBaseUrl();
    await page.request.post(`${baseUrl}/api/hazes`, {
      data: { contentMdx: "First mobile haze" },
    });
    await page.request.post(`${baseUrl}/api/hazes`, {
      data: { contentMdx: "Second mobile haze" },
    });

    await page.goto(`${getBaseUrl()}/haze/overview`);
    await expectNoHorizontalOverflow(page);

    const cards = page.locator("[data-haze-id]");
    await cards.nth(0).tap();
    await cards.nth(0).getByRole("checkbox").tap();
    await cards.nth(1).getByRole("checkbox").tap();

    await expect(page.getByText(/2 seleccionad/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Unificar|Merge/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("T4: mobile-summit-board-and-card-panel", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/summit`);
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: /Nueva card en/i }).first().tap();
    const input = page.getByPlaceholder("Título de la card…").first();
    await input.fill("Mobile Summit Card");
    await input.press("Enter");

    await page.getByText("Mobile Summit Card").first().tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(380);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: /Cerrar/i }).tap();
    await expect(dialog).toBeHidden();
  });

  test("T5: pwa-manifest-and-sw", async ({ page }) => {
    const manifestRes = await page.request.get(`${getBaseUrl()}/manifest.webmanifest`);
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe("Path");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === "192x192")).toBe(true);
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);

    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(`${getBaseUrl()}${icon.src}`);
      expect(iconRes.status()).toBe(200);
    }

    const swRes = await page.request.get(`${getBaseUrl()}/sw.js`);
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["content-type"]).toContain("javascript");

    await page.goto(`${getBaseUrl()}/haze`);
    const registered = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    expect(registered).toBe(true);
  });

  test("T6: mobile-topbar-swipe-navigation", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze`);
    await expect(page).toHaveURL(/\/haze$/);

    await swipeHeader(page, "left");
    await expect(page).toHaveURL(/\/ground$/);

    await swipeHeader(page, "left");
    await expect(page).toHaveURL(/\/summit$/);

    // Stops at Summit end
    await swipeHeader(page, "left");
    await expect(page).toHaveURL(/\/summit$/);

    await swipeHeader(page, "right");
    await expect(page).toHaveURL(/\/ground$/);

    await swipeHeader(page, "right");
    await expect(page).toHaveURL(/\/haze$/);

    // Stops at Haze end
    await swipeHeader(page, "right");
    await expect(page).toHaveURL(/\/haze$/);
  });

  test("T7: mobile-haze-backdrop-exits-capture", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze`);
    const editor = page.locator(".mdxeditor [contenteditable]");
    await editor.tap();
    await page.keyboard.type("Mobile backdrop flush");

    // Tap near bottom-left of viewport outside the centered capture card
    await page.touchscreen.tap(10, 820);
    await expect(page).toHaveURL(/\/haze\/overview$/);
    await expect(page.getByText("Mobile backdrop flush")).toBeVisible();
  });

  test("T8: home-app-setting-redirect", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze`);
    await page.getByRole("button", { name: "Cambiar de sub-app" }).tap();
    await page.getByRole("menuitem", { name: "Ajustes" }).tap();

    await page.getByLabel("App de inicio").selectOption("ground");
    await page.keyboard.press("Escape");

    // Opening / renders Ground directly at / without redirecting to /ground
    await page.goto(`${getBaseUrl()}/`);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: /barra lateral/i })).toBeVisible();

    // Settings still reflects "ground" after full reload, and swipe from / works
    await page.getByRole("button", { name: /barra lateral/i }).tap();
    await page.getByRole("button", { name: "Cambiar de sub-app" }).tap();
    await page.getByRole("menuitem", { name: "Ajustes" }).tap();
    await expect(page.getByLabel("App de inicio")).toHaveValue("ground");
    await page.getByLabel("App de inicio").selectOption("summit");
    await page.keyboard.press("Escape");

    await page.goto(`${getBaseUrl()}/`);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Summit");

    await swipeHeader(page, "right");
    await expect(page).toHaveURL(/\/ground$/);

    await page.getByRole("button", { name: /barra lateral/i }).tap();
    await page.getByRole("button", { name: "Cambiar de sub-app" }).tap();
    await page.getByRole("menuitem", { name: "Ajustes" }).tap();
    await page.getByLabel("App de inicio").selectOption("haze");
    await page.keyboard.press("Escape");

    await page.goto(`${getBaseUrl()}/`);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Haze");
  });

  test("T9: mobile-haze-card-two-tap", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const res = await page.request.post(`${baseUrl}/api/hazes`, {
      data: { contentMdx: "Two tap mobile haze" },
    });
    const created = (await res.json()) as { id: string };

    await page.goto(`${baseUrl}/haze/overview`);
    const card = page.locator(`[data-haze-id="${created.id}"]`);
    const checkbox = card.getByRole("checkbox");
    const deleteBtn = card.getByRole("button", { name: "Borrar haze" });

    await expect(checkbox).toHaveCSS("opacity", "0");
    await expect(deleteBtn).toHaveCSS("opacity", "0");

    // 1st tap reveals hover actions without opening Capture
    await card.tap();
    await expect(page).toHaveURL(/\/haze\/overview$/);
    await expect(checkbox).toHaveCSS("opacity", "1");
    await expect(deleteBtn).toHaveCSS("opacity", "1");

    // 2nd tap opens Capture
    await card.tap();
    await expect(page).toHaveURL(new RegExp(`/haze\\?haze=${created.id}$`));
  });

  test.describe("pwa-update-banner", () => {
    test.use({ serviceWorkers: "block" });

    test("T10: pwa-update-banner", async ({ page }) => {
      const baseUrl = getBaseUrl();
      const healthRes = await page.request.get(`${baseUrl}/api/health`);
      expect(healthRes.status()).toBe(200);
      expect(healthRes.headers()["cache-control"]).toContain("no-store");
      const healthJson = (await healthRes.json()) as { ok?: boolean; version?: string };
      expect(healthJson.ok).toBe(true);
      expect(typeof healthJson.version).toBe("string");
      expect(healthJson.version!.length).toBeGreaterThan(0);

      await page.route("**/api/health", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "Cache-Control": "no-store" },
          body: JSON.stringify({ ok: true, db: "connected", version: "99.0.0" }),
        })
      );

      await page.goto(`${baseUrl}/haze`);
      await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toBeVisible();

      const banner = page.getByTestId("app-update-banner");
      await expect(async () => {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await expect(banner).toBeVisible({ timeout: 500 });
      }).toPass();
      await expect(banner).toContainText("Nueva versión disponible");
      await expectNoHorizontalOverflow(page);

      // Dismiss hides the banner for the current session
      await banner.getByRole("button", { name: "Descartar aviso de actualización" }).tap();
      await expect(banner).toBeHidden();

      // After a fresh load, a new version mismatch shows the banner again and "Actualizar" reloads
      await page.reload();
      await expect(async () => {
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await expect(banner).toBeVisible({ timeout: 500 });
      }).toPass();

      await page.unroute("**/api/health");
      await Promise.all([
        page.waitForEvent("load"),
        banner.getByRole("button", { name: "Actualizar" }).tap(),
      ]);
      await expect(banner).toBeHidden();
    });
  });

  test("T11: mobile-no-input-zoom", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/summit`);
    const viewportContent = await page
      .locator('meta[name="viewport"]')
      .getAttribute("content");
    expect(viewportContent).toContain("maximum-scale=1");

    const searchInput = page.getByPlaceholder(/Buscar/i);
    await searchInput.tap();
    await expect(searchInput).toBeFocused();
    const scale = await page.evaluate(() => window.visualViewport?.scale ?? 1);
    expect(scale).toBe(1);
  });
});
