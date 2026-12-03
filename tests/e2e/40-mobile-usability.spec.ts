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
      { path: "/haze/capture", app: "haze" },
      { path: "/ground", app: "ground" },
      { path: "/summit", app: "summit" },
    ];
    for (const { path, app } of cases) {
      await page.goto(`${getBaseUrl()}${path}`);
      await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toBeVisible();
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

    // Ground Home no activa ningún proyecto por defecto (ground-home.md R1):
    // se activa el proyecto del documento antes de seleccionarlo.
    await page.locator("aside nav button.font-medium").filter({ hasText: "Mobile Project" }).tap();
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

    await page.goto(`${getBaseUrl()}/haze`);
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

    // Swipe from Haze Capture content area does NOT switch sub-apps while editing
    await page.goto(`${getBaseUrl()}/haze/capture`);
    await page.evaluate(() => {
      const card = document.querySelector("[data-testid='haze-capture-card']");
      if (!card) throw new Error("No capture card");
      const rect = card.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      const mkTouch = (x: number) =>
        new Touch({ identifier: 1, target: card, clientX: x, clientY: y });
      card.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(rect.left + rect.width * 0.8)],
          changedTouches: [mkTouch(rect.left + rect.width * 0.8)],
        })
      );
      card.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
          changedTouches: [mkTouch(rect.left + rect.width * 0.1)],
        })
      );
    });
    await expect(page).toHaveURL(/\/haze\/capture$/);
  });

  test("T7: mobile-haze-backdrop-exits-capture", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze/capture`);
    const editor = page.locator(".mdxeditor [contenteditable]");
    await editor.tap();
    await page.keyboard.type("Mobile backdrop flush");

    // Tap near bottom-left of viewport outside the centered capture card
    await page.touchscreen.tap(10, 820);
    await expect(page).toHaveURL(/\/haze$/);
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

    await page.goto(`${baseUrl}/haze`);
    const card = page.locator(`[data-haze-id="${created.id}"]`);
    const checkbox = card.getByRole("checkbox");
    const deleteBtn = card.getByRole("button", { name: "Borrar haze" });

    await expect(checkbox).toHaveCSS("opacity", "0");
    await expect(deleteBtn).toHaveCSS("opacity", "0");

    // 1st tap reveals hover actions without opening Capture
    await card.tap();
    await expect(page).toHaveURL(/\/haze$/);
    await expect(checkbox).toHaveCSS("opacity", "1");
    await expect(deleteBtn).toHaveCSS("opacity", "1");

    // 2nd tap opens Capture
    await card.tap();
    await expect(page).toHaveURL(new RegExp(`/haze/capture\\?haze=${created.id}$`));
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

    await page.getByTestId("summit-mobile-filters-toggle").tap();
    const searchInput = page.getByPlaceholder(/Buscar/i);
    await searchInput.tap();
    await expect(searchInput).toBeFocused();
    const scale = await page.evaluate(() => window.visualViewport?.scale ?? 1);
    expect(scale).toBe(1);
  });

  test("T12: mobile-command-palette-and-ground-switcher", async ({ page }) => {
    for (const path of ["/haze", "/ground", "/summit"]) {
      await page.goto(`${getBaseUrl()}${path}`);
      const searchBtn = page.getByTestId("mobile-search-button");
      await expect(searchBtn).toBeVisible();
      await searchBtn.tap();
      const paletteInput = page.getByPlaceholder(/Buscar documentos, hazes, cards/i);
      await expect(paletteInput).toBeVisible();
      await paletteInput.press("Escape");
      await expect(paletteInput).toBeHidden();
    }

    // In Ground with drawer closed, AppSwitcher is visible in main header and navigates to Summit
    await page.goto(`${getBaseUrl()}/ground`);
    const switcher = page.locator("header").getByRole("button", { name: "Cambiar de sub-app" });
    await expect(switcher).toBeVisible();
    await switcher.tap();
    await page.getByRole("menuitem", { name: "Summit" }).tap();
    await expect(page).toHaveURL(/\/summit/);
  });

  test("T13: mobile-haze-capture-and-overview-fab", async ({ page }) => {
    // Short viewport simulating open virtual keyboard (390x480)
    await page.setViewportSize({ width: 390, height: 480 });
    await page.goto(`${getBaseUrl()}/haze/capture`);
    const editor = page.locator(".mdxeditor [contenteditable]").first();
    await expect(editor).toBeVisible();
    await editor.tap();
    await editor.fill("Idea mobile viewport");

    const saveBtn = page.getByRole("button", { name: "Guardar" });
    const groundBtn = page.getByRole("button", { name: "Enviar a Ground" });
    await expect(saveBtn).toBeVisible();
    await expect(groundBtn).toBeVisible();
    const saveBox = await saveBtn.boundingBox();
    expect(saveBox).not.toBeNull();
    expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(480);

    // Explicit back button flushes and navigates to Overview
    await page.getByTestId("haze-capture-back").tap();
    await expect(page).toHaveURL(/\/haze$/);
    await expect(page.getByText("Idea mobile viewport").first()).toBeVisible();

    // FAB in Overview opens /haze/capture
    await page.setViewportSize({ width: 390, height: 844 });
    const fab = page.getByTestId("haze-overview-fab");
    await expect(fab).toBeVisible();
    await fab.tap();
    await expect(page).toHaveURL(/\/haze\/capture$/);
  });

  test("T14: mobile-ground-tree-action-button", async ({ page, request }) => {
    const proj = await request.post(`${getBaseUrl()}/api/projects`, {
      data: { name: "MobProj" },
    });
    const project = await proj.json();
    const docRes = await request.post(`${getBaseUrl()}/api/projects/${project.id}/docs`, {
      data: { title: "MobParentDoc", contentMdx: "Hello" },
    });
    const doc = await docRes.json();

    await page.goto(`${getBaseUrl()}/ground?doc=${doc.id}`);
    const mobileBreadcrumb = page.getByTestId("ground-breadcrumb");
    await expect(mobileBreadcrumb).toBeVisible();
    await expect(mobileBreadcrumb).toContainText("MobParentDoc");
    await expect(page.getByTestId("ground-mobile-breadcrumb-back")).toBeVisible();

    // Edge swipe from left (x <= 24) with touchmove opens drawer 1:1
    await page.evaluate(() => {
      const main = document.querySelector("main[data-app='ground']");
      if (!main) throw new Error("No Ground <main> found");
      const mkTouch = (x: number) =>
        new Touch({ identifier: 1, target: main, clientX: x, clientY: 300 });
      main.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(10)],
          changedTouches: [mkTouch(10)],
        })
      );
      main.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(90)],
          changedTouches: [mkTouch(90)],
        })
      );
      main.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
          changedTouches: [mkTouch(120)],
        })
      );
    });
    await expect(page.getByTestId("ground-sidebar-backdrop")).toBeVisible();

    // Action button ⋮ on project and document opens context menu
    const projActions = page.getByTestId(`project-actions-${project.id}`);
    await expect(projActions).toBeVisible();
    await projActions.tap();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");

    const docRow = page.locator(`[data-doc-id="${doc.id}"]`);
    const docActions = docRow.getByRole("button", { name: "Acciones" });
    await expect(docActions).toBeVisible();
    await docActions.tap();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");

    // Swipe left on drawer closes it
    await page.evaluate(() => {
      const aside = document.querySelector("main[data-app='ground'] aside");
      if (!aside) throw new Error("No Ground <aside> found");
      const mkTouch = (x: number) =>
        new Touch({ identifier: 2, target: aside, clientX: x, clientY: 300 });
      aside.dispatchEvent(
        new TouchEvent("touchstart", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(200)],
          changedTouches: [mkTouch(200)],
        })
      );
      aside.dispatchEvent(
        new TouchEvent("touchmove", {
          bubbles: true,
          cancelable: true,
          touches: [mkTouch(100)],
          changedTouches: [mkTouch(100)],
        })
      );
      aside.dispatchEvent(
        new TouchEvent("touchend", {
          bubbles: true,
          cancelable: true,
          touches: [],
          changedTouches: [mkTouch(70)],
        })
      );
    });
    await expect(page.getByTestId("ground-sidebar-backdrop")).toBeHidden();
  });

  test("T15: mobile-summit-collapsible-filters-and-column-tabs", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/summit`);
    const filterToggle = page.getByTestId("summit-mobile-filters-toggle");
    await expect(filterToggle).toBeVisible();
    await expect(filterToggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByPlaceholder(/Buscar/i)).toBeHidden();

    await filterToggle.tap();
    await expect(filterToggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByPlaceholder(/Buscar/i)).toBeVisible();

    const tabs = page.getByTestId("summit-mobile-column-tabs");
    await expect(tabs).toBeVisible();
    const secondTab = tabs.getByRole("button").nth(1);
    await secondTab.tap();
    await expect(secondTab).toBeVisible();
  });

  test("T16: mobile-summit-move-card-without-drag", async ({ page, request }) => {
    const boardRes = await request.get(`${getBaseUrl()}/api/summit/board`);
    const board = await boardRes.json();
    expect(board.columns.length).toBeGreaterThanOrEqual(2);
    const colA = board.columns[0];
    const colB = board.columns[1];

    const cardRes = await request.post(`${getBaseUrl()}/api/cards`, {
      data: { columnId: colA.id, title: "MobileMoveCard" },
    });
    const card = await cardRes.json();

    await page.goto(`${getBaseUrl()}/summit/card/${card.id}`);
    const moveSelect = page.getByTestId("card-panel-move-column");
    await expect(moveSelect).toBeVisible();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/move") && r.ok()),
      moveSelect.selectOption(colB.id),
    ]);

    await page.reload();
    await expect(page.getByTestId("card-panel-move-column")).toHaveValue(colB.id);

    // Also move back to colA from CardMenu on the board without opening CardPanel
    await page.goto(`${getBaseUrl()}/summit`);
    await page.getByTestId("summit-mobile-column-tabs").getByRole("button").nth(1).tap();
    await page.getByRole("button", { name: "Acciones de la card MobileMoveCard", exact: true }).tap();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/move") && r.ok()),
      page.getByRole("menuitem", { name: colA.name }).tap(),
    ]);
    await expect(
      page.locator(`[data-column-id="${colA.id}"]`).getByText("MobileMoveCard")
    ).toBeVisible();
  });
});
