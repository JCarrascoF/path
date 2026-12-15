/**
 * Haze — Overview (grid, filtros, selección, batch bar).
 * Spec: docs/haze/spec/overview.md — T1–T13, 1:1.
 */
import { test, expect } from "../helpers/db-fixture";
import { getBaseUrl } from "../helpers/api";
import {
  gotoHazeOverview,
  createHazeApi,
  createTagApi,
  createProjectApi,
  getHazesApi,
  getProjectsApi,
  getDocsByProjectId,
  mergeHazesApi,
  groundBatchHazesApi,
  toggleOverviewTag,
} from "../helpers/haze";

const PLUS_BUTTON = 'button[aria-label="Nuevo haze"]';

/** Click the checkbox on the card whose content contains `snippet`. */
async function selectByContent(page: import("@playwright/test").Page, snippet: string) {
  const card = page.locator("div[data-haze-id]", { hasText: snippet }).first();
  await card.hover();
  await card.locator('input[type="checkbox"]').evaluate((el: HTMLInputElement) => el.click());
}

test.describe("Haze — Overview", () => {

  test("T1: overview-grid — 5 hazes render in masonry with natural heights; first card is newest", async ({ page }) => {
    const ids: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const h = await createHazeApi(getBaseUrl(), `haze ${i}`);
      ids.push(h.id);
      // 15ms apart so createdAt ordering is stable.
      await new Promise((r) => setTimeout(r, 15));
    }
    const longBody = Array.from({ length: 6 }, (_, idx) => `Línea ${idx + 1} con contenido extenso`).join("\n");
    const newest = await createHazeApi(getBaseUrl(), `haze 5\n${longBody}`);
    ids.push(newest.id);

    await gotoHazeOverview(page);
    const cards = page.locator("div[data-haze-id]");
    await expect(cards).toHaveCount(5);
    // First card = most recent = haze 5.
    const firstCard = cards.first();
    await expect(firstCard).toHaveAttribute("data-haze-id", ids[4]);
    await expect(firstCard).toHaveText(/haze 5/);

    // Masonry natural heights: long card is taller than short card.
    const longBox = await firstCard.boundingBox();
    const shortBox = await cards.nth(1).boundingBox();
    expect(longBox).not.toBeNull();
    expect(shortBox).not.toBeNull();
    expect(longBox!.height).toBeGreaterThan(shortBox!.height);
  });

  test("T2: overview-filter-text — 'hola' filter shows only the matching haze", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "hola mundo");
    await createHazeApi(getBaseUrl(), "foo bar");

    await gotoHazeOverview(page);
    await page.locator('input[aria-label="Filtro de texto"]').fill("hola");
    await expect(page.locator("div[data-haze-id]", { hasText: "hola mundo" })).toHaveCount(1);
    await expect(page.locator("div[data-haze-id]", { hasText: "foo bar" })).toHaveCount(0);
  });

  test("T3: overview-filter-tags-tri-state — selected AND, excluded NOT-any", async ({ page }) => {
    const a = await createTagApi(getBaseUrl(), "a");
    const b = await createTagApi(getBaseUrl(), "b");
    const c = await createTagApi(getBaseUrl(), "c");
    const d = await createTagApi(getBaseUrl(), "d");
    await createHazeApi(getBaseUrl(), "haze ab", [a.id, b.id]);
    await createHazeApi(getBaseUrl(), "haze ac", [a.id, c.id]);

    await gotoHazeOverview(page);
    // Start clean (sessionStorage persisted from previous tests must be flushed).
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    // Select "a" → both hazes (AND on empty selected).
    await toggleOverviewTag(page, "a");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toBeVisible();
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toBeVisible();

    // Cycle "b" → selected "b" → AND(selected=[a,b]) → only "haze ab".
    await toggleOverviewTag(page, "b");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toBeVisible();
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toHaveCount(0);

    // Cycle "a" (2nd time, from selected) → excluded a, selected=[b] →
    // NOT-any(excluded=[a]) → both hazes have "a" → neither appears.
    await toggleOverviewTag(page, "a");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toHaveCount(0);
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toHaveCount(0);

    // Exclude a tag not present in any haze → adds to excluded. Now excluded=[a,d], selected=[b].
    // "haze ab" has b (passes AND) but has a (fails NOT-any) → not visible.
    // "haze ac" has no b (fails AND) → not visible.
    await toggleOverviewTag(page, "d");
    await toggleOverviewTag(page, "d");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toHaveCount(0);
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toHaveCount(0);
  });

  test("T4: overview-selection-persist — selection survives filter change; 'clear selection' resets", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "selectable one");
    await createHazeApi(getBaseUrl(), "selectable two");
    await createHazeApi(getBaseUrl(), "unrelated haze");

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    await selectByContent(page, "selectable one");
    await selectByContent(page, "selectable two");
    await expect(page.locator("text=2 seleccionado(s)")).toBeVisible();

    // Apply a text filter that hides one of the selected cards — selection persists.
    await page.locator('input[aria-label="Filtro de texto"]').fill("selectable");
    await expect(page.locator("text=2 seleccionado(s)")).toBeVisible();

    // Clear selection via the batch bar button.
    await page.locator("button", { hasText: "Limpiar selección" }).click();
    await expect(page.locator("text=seleccionado(s)")).toHaveCount(0);
  });

  test("T5: overview-filter-date-last7d — 'Last 7 days' shows only hazes within 7 days", async ({ page }) => {
    const fresh = await createHazeApi(getBaseUrl(), "fresh haze");
    // Backdate one haze by 8 days so it falls outside the 7-day window.
    const { Pool } = require("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const oldHaze = await createHazeApi(getBaseUrl(), "old haze");
    await pool.query(
      'UPDATE "hazes" SET "createdAt" = NOW() - INTERVAL \'8 days\' WHERE id = $1',
      [oldHaze.id]
    );
    await pool.end();

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    // Both hazes visible initially.
    await expect(page.locator("div[data-haze-id]", { hasText: "fresh haze" })).toBeVisible();
    await expect(page.locator("div[data-haze-id]", { hasText: "old haze" })).toBeVisible();

    // Activate "Last 7 days" inside Date popover → only the fresh haze remains.
    await page.locator('[data-testid="filter-date-btn"]').click();
    await page.locator('[data-testid="filter-date-popover"] button', { hasText: "Últimos 7 días" }).click();
    await expect(page.locator("div[data-haze-id]", { hasText: "fresh haze" })).toBeVisible();
    await expect(page.locator("div[data-haze-id]", { hasText: "old haze" })).toHaveCount(0);
    await expect(page.locator('[data-testid="filter-date-clear-btn"]')).toBeVisible();
  });

  test("T6: card-fullscreen-and-ground — fullscreen ring + individual Ground from card", async ({ page }) => {
    const project = await createProjectApi(getBaseUrl(), "Ground");
    const haze1 = await createHazeApi(getBaseUrl(), "card one");
    const haze2 = await createHazeApi(getBaseUrl(), "card two");

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    // Fullscreen the first card (newest = haze2); actions reveal on hover.
    const card = page.locator(`div[data-haze-id="${haze2.id}"]`);
    const actions = card.getByTestId("haze-card-actions");
    const fullscreenBtn = card.locator("button[aria-label='Pantalla completa']");
    const groundBtn = card.locator("button", { hasText: "Ground" });
    await expect(actions).toHaveCSS("opacity", "0");
    await card.hover();
    await expect(actions).toHaveCSS("opacity", "1");
    await fullscreenBtn.click();
    // Ring visible on the fullscreen card.
    await expect(card).toHaveClass(/ring-2/);
    await expect(card.locator("button[aria-label='Salir de pantalla completa']")).toBeVisible();

    // Ground the fullscreen card to the existing project.
    await groundBtn.click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("Ground");
    await page.locator("[data-testid='project-picker-list'] button", { hasText: "Ground" }).first().click();
    const groundRes = page.waitForResponse(
      (r) => r.url().includes("/ground") && r.request().method() === "POST" && r.ok()
    );
    await page.locator("button", { hasText: "Confirmar" }).last().click();
    await groundRes;
    // The grounded haze (haze2) is removed; the other haze (haze1) remains.
    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes).toHaveLength(1);
    expect(hazes[0].contentMdx).toBe("card one");
    // 1 doc created in the project with title derived from first line.
    const docs = await getDocsByProjectId(getBaseUrl(), project.id);
    expect(docs).toHaveLength(1);
    expect(docs[0].title).toBe("card two");
    expect(docs[0].contentMdx).toBe("");
    // Fullscreen reset (UI remains in Overview).
    await expect(page.locator(`div[data-haze-id="${haze2.id}"]`)).toHaveCount(0);
  });

  test("T7: batchbar-tags-button — 'tags' button opens the Overview tag picker", async ({ page }) => {
    const a = await createTagApi(getBaseUrl(), "a");
    const b = await createTagApi(getBaseUrl(), "b");
    await createHazeApi(getBaseUrl(), "batch tag one", [a.id]);
    await createHazeApi(getBaseUrl(), "batch tag two", [b.id]);

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    await selectByContent(page, "batch tag one");
    await expect(page.locator("text=1 seleccionado(s)")).toBeVisible();
    await selectByContent(page, "batch tag two");
    await expect(page.locator("text=2 seleccionado(s)")).toBeVisible();
    // Batch bar visible with the "tags" button.
    const batchTagsBtn = page.getByRole("button", { name: "tags", exact: true });
    await expect(batchTagsBtn).toBeVisible();

    // Click "tags" → the Overview tag picker opens.
    await batchTagsBtn.click();
    await expect(page.locator('input[aria-label="Filtrar tags…"]')).toBeVisible();

    // Select a tag → the filter applies to Overview.
    await toggleOverviewTag(page, "a");
    await expect(page.locator("div[data-haze-id]", { hasText: "batch tag one" })).toBeVisible();
    await expect(page.locator("div[data-haze-id]", { hasText: "batch tag two" })).toHaveCount(0);
  });
});

test.describe("Haze — §6 Batch", () => {

  test("T8: merge — 2 hazes merged into one with '---' separator, oldest createdAt, tag union", async ({ page }) => {
    const tag1 = await createTagApi(getBaseUrl(), "tagA");
    const h1 = await createHazeApi(getBaseUrl(), "hola", [tag1.id]);
    await new Promise((r) => setTimeout(r, 15));
    const h2 = await createHazeApi(getBaseUrl(), "mundo");

    const merged = await mergeHazesApi(getBaseUrl(), [h1.id, h2.id]);
    expect(merged.contentMdx).toBe("hola\n---\nmundo");
    expect(new Date(merged.createdAt).getTime()).toBeLessThanOrEqual(new Date(h1.createdAt).getTime());
    // Tags = union without dup (h1 tags + h2 no tags = [tagA]).
    expect(merged.tags.map((t) => t.id)).toEqual([tag1.id]);
    // Sources removed.
    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes.some((h) => h.id === h1.id)).toBe(false);
    expect(hazes.some((h) => h.id === h2.id)).toBe(false);
    expect(hazes.some((h) => h.id === merged.id)).toBe(true);
  });

  test("T9: merge-disabled — the Merge button is disabled with 1 selected", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "single haze");

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    await selectByContent(page, "single haze");
    const mergeBtn = page.locator("button", { hasText: "Merge" }).first();
    await expect(mergeBtn).toBeDisabled();
  });

  test("T10: ground-batch — 3 hazes grounded to one project; docs inherit tags", async ({ page }) => {
    const a = await createTagApi(getBaseUrl(), "a");
    const b = await createTagApi(getBaseUrl(), "b");
    const h1 = await createHazeApi(getBaseUrl(), "bg a", [a.id]);
    const h2 = await createHazeApi(getBaseUrl(), "bg b", [b.id]);
    const h3 = await createHazeApi(getBaseUrl(), "bg c", [a.id]);

    const res = await groundBatchHazesApi(getBaseUrl(), [h1.id, h2.id, h3.id], "Ground");
    expect(res.docIds).toHaveLength(3);

    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes).toHaveLength(0);

    const projects = await getProjectsApi(getBaseUrl());
    const ground = projects.find((p) => p.name === "Ground");
    if (!ground) throw new Error("Ground project not created");
    const docs = await getDocsByProjectId(getBaseUrl(), ground.id);
    expect(docs).toHaveLength(3);
    expect(docs.map((d) => d.title).sort()).toEqual(["bg a", "bg b", "bg c"]);
  });
});

test.describe("Haze — §7 Cross-cutting", () => {

  test("T11: overview-plus-button-opens-new-haze — nuevo haze interable en Overview → /haze/capture", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "foo");
    await gotoHazeOverview(page);

    // Botón de nuevo haze interactuable en Overview (R10).
    const plus = page.locator(PLUS_BUTTON);
    await expect(plus).toBeVisible();
    await expect(plus).toBeEnabled();

    await plus.click();
    await expect(page).toHaveURL(/\/haze\/capture$/);

    // Editor focalizado al llegar a Capture.
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeFocused();
  });

  test("T12: overview-card-title-relative-date-and-delete", async ({ page }) => {
    await page.request.post("/api/hazes", {
      data: { contentMdx: "Titulo destacado\nCuerpo secundario" },
    });
    await page.goto("/haze");

    const card = page.locator("[data-haze-id]").filter({ hasText: "Titulo destacado" }).first();
    await expect(card).toBeVisible();
    await expect(card.locator("time")).toHaveAttribute("title", /.+/);

    await card.hover();
    await card.getByRole("button", { name: "Borrar haze" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(card).toBeVisible();

    await card.hover();
    await card.getByRole("button", { name: "Borrar haze" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(card).toBeHidden();
  });

  test("T13: overview-checkbox-hover-and-selection", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "haze hover one");
    await createHazeApi(getBaseUrl(), "haze hover two");
    await gotoHazeOverview(page);

    const card1 = page.locator("[data-haze-id]").filter({ hasText: "haze hover one" }).first();
    const card2 = page.locator("[data-haze-id]").filter({ hasText: "haze hover two" }).first();
    const cb1 = card1.locator('input[type="checkbox"]');
    const cb2 = card2.locator('input[type="checkbox"]');

    await expect(cb1).toHaveCSS("opacity", "0");
    await expect(cb2).toHaveCSS("opacity", "0");

    await card1.hover();
    await expect(cb1).toHaveCSS("opacity", "1");

    await cb1.check();
    await page.mouse.move(0, 0);
    await expect(cb1).toHaveCSS("opacity", "1");
    await expect(cb2).toHaveCSS("opacity", "1");
  });

  test("T14: overview-url-cleanup-and-link-preview", async ({ page }) => {
    const rawUrl = "https://www.instagram.com/reel/DdYvrNLtxDM/?stkn\\=MXVjMngxdjI0MHNyMw\\=\\=";
    await createHazeApi(getBaseUrl(), `${rawUrl}\n${rawUrl}`);

    // Also verify rich linkPreview rendering deterministically without external network.
    await page.route("**/api/hazes*", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      const rows = (await response.json()) as Array<Record<string, unknown>>;
      const enriched = rows.map((r, idx) =>
        idx === 0
          ? {
              ...r,
              linkPreview: {
                url: "https://www.instagram.com/reel/DdYvrNLtxDM/?stkn=MXVjMngxdjI0MHNyMw==",
                domain: "instagram.com",
                title: "Reel de ejemplo",
                description: "Descripción OG del enlace",
              },
            }
          : r
      );
      await route.fulfill({ response, json: enriched });
    });

    await gotoHazeOverview(page);
    const preview = page.locator('[data-testid="haze-link-preview"]').first();
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("instagram.com");
    await expect(preview).toContainText("Reel de ejemplo");
    await expect(preview).toContainText("Descripción OG del enlace");
    await expect(preview.locator('a[aria-label="Abrir enlace"]')).toHaveAttribute("target", "_blank");
    await expect(page.locator("[data-haze-id]").first()).not.toContainText("\\=");
    await expect(page.locator("[data-haze-id]").first()).not.toContainText("stkn=");
  });

  test("T15: overview-sort-by-date-and-size", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "medium length haze");
    await new Promise((r) => setTimeout(r, 20));
    await createHazeApi(getBaseUrl(), "this is the longest haze content for sorting verification");
    await new Promise((r) => setTimeout(r, 20));
    await createHazeApi(getBaseUrl(), "tiny");

    await gotoHazeOverview(page);
    const cards = page.locator("[data-haze-id]");
    const sortSelect = page.locator('[data-testid="haze-sort-select"]');

    // Default: newest first
    await expect(cards.first()).toContainText("tiny");

    await sortSelect.selectOption("oldest");
    await expect(cards.first()).toContainText("medium length haze");

    await sortSelect.selectOption("longest");
    await expect(cards.first()).toContainText("this is the longest haze content");

    await sortSelect.selectOption("shortest");
    await expect(cards.first()).toContainText("tiny");

    // Persists in sessionStorage across reload
    await page.reload();
    await expect(page.locator('[data-testid="haze-sort-select"]')).toHaveValue("shortest");
    await expect(page.locator("[data-haze-id]").first()).toContainText("tiny");
  });

  test("T16: overview-filter-untagged", async ({ page }) => {
    const tag = await createTagApi(getBaseUrl(), "work");
    await createHazeApi(getBaseUrl(), "with-tag item", [tag.id]);
    await createHazeApi(getBaseUrl(), "no-tag item");

    await gotoHazeOverview(page);
    await page.locator('button[data-filter-tags="true"]').click();
    const untaggedBtn = page.locator('button[data-filter-untagged="true"]');
    await untaggedBtn.click();
    await expect(untaggedBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-haze-id]", { hasText: "no-tag item" })).toBeVisible();
    await expect(page.locator("[data-haze-id]", { hasText: "with-tag item" })).toHaveCount(0);

    // Selecting a tag in Tags clears Untagged
    await page.keyboard.press("Escape");
    await toggleOverviewTag(page, "work");
    await expect(page.locator("[data-haze-id]", { hasText: "with-tag item" })).toBeVisible();
    await expect(page.locator("[data-haze-id]", { hasText: "no-tag item" })).toHaveCount(0);
    await page.locator('button[data-filter-tags="true"]').click();
    await expect(page.locator('button[data-filter-untagged="true"]')).toHaveAttribute("aria-pressed", "false");
  });

  test("T17: overview-card-copy-and-sanitized-excerpt", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await createHazeApi(getBaseUrl(), "Linea\\=uno\n\n\nLinea dos");

    await gotoHazeOverview(page);
    const card = page.locator("[data-haze-id]").first();
    await expect(card).toContainText("Linea=uno");
    await expect(card).not.toContainText("\\=");

    await card.hover();
    await card.getByRole("button", { name: "Copiar haze" }).click();
    await expect(card.getByRole("button", { name: "Copiado" })).toBeVisible();
  });

  test("T18: overview-card-tag-colors-and-gradient", async ({ page }) => {
    const tBlue = await createTagApi(getBaseUrl(), "cblue", "blue");
    const tRose = await createTagApi(getBaseUrl(), "crose", "rose");
    const tPlain = await createTagApi(getBaseUrl(), "cplain", null);

    await createHazeApi(getBaseUrl(), "card single color", [tBlue.id]);
    await createHazeApi(getBaseUrl(), "card gradient color", [tBlue.id, tRose.id]);
    await createHazeApi(getBaseUrl(), "card plain tag", [tPlain.id]);

    await gotoHazeOverview(page);

    const cardSingle = page.locator("[data-haze-id]", { hasText: "card single color" });
    const barSingle = cardSingle.locator('[data-testid="haze-color-bar"]');
    await expect(barSingle).toBeVisible();
    await expect(cardSingle.locator('[data-testid="haze-card-footer"]')).toHaveCSS("opacity", "0");
    await cardSingle.hover();
    await expect(cardSingle.locator('[data-testid="haze-card-footer"]')).toHaveCSS("opacity", "1");
    await expect(cardSingle.locator('[data-tag-color="blue"]')).toBeVisible();
    await expect(cardSingle.locator("time")).toBeVisible();
    const bgSingle = await barSingle.evaluate((el) => el.style.background);
    expect(bgSingle).not.toContain("linear-gradient");

    const cardGrad = page.locator("[data-haze-id]", { hasText: "card gradient color" });
    const barGrad = cardGrad.locator('[data-testid="haze-color-bar"]');
    await expect(barGrad).toBeVisible();
    const bgGrad = await barGrad.evaluate((el) => el.style.background);
    expect(bgGrad).toContain("linear-gradient");

    const cardPlain = page.locator("[data-haze-id]", { hasText: "card plain tag" });
    await expect(cardPlain.locator('[data-testid="haze-color-bar"]')).toHaveCount(0);
  });

  test("T19: overview-quick-colored-tag-pills", async ({ page }) => {
    const tBlue = await createTagApi(getBaseUrl(), "qblue", "blue");
    const tRose = await createTagApi(getBaseUrl(), "qrose", "rose");
    await createHazeApi(getBaseUrl(), "haze azul", [tBlue.id]);
    await createHazeApi(getBaseUrl(), "haze rosa", [tRose.id]);

    await gotoHazeOverview(page);
    await expect(page.locator('[data-testid="haze-quick-tag-pills"]')).toHaveCount(0);

    await page.locator('button[data-filter-tags="true"]').click();
    const tagBlue = page.locator('[data-testid="tag-option-qblue"]');
    await expect(tagBlue).toBeVisible();
    await tagBlue.click();
    await expect(page.locator("[data-haze-id]", { hasText: "haze azul" })).toBeVisible();
    await expect(page.locator("[data-haze-id]", { hasText: "haze rosa" })).toHaveCount(0);
  });

  test("T20: overview-desk-shuffle", async ({ page }) => {
    const tAlpha = await createTagApi(getBaseUrl(), "alpha");
    const tBeta = await createTagApi(getBaseUrl(), "beta");
    await createHazeApi(getBaseUrl(), "desk note one", [tAlpha.id]);
    await createHazeApi(getBaseUrl(), "desk note two", [tAlpha.id]);
    await createHazeApi(getBaseUrl(), "desk note three", [tBeta.id]);

    await gotoHazeOverview(page);
    const cards = page.locator("[data-haze-id]");
    await expect(cards).toHaveCount(3);

    const before = await cards.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.left)},${Math.round(r.top)}`;
      })
    );
    await page.locator('[data-testid="haze-reorder-menu-btn"]').click();
    await page.locator('[data-testid="haze-reorder-desk-btn"]').click();
    await expect
      .poll(async () =>
        cards.evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return `${Math.round(r.left)},${Math.round(r.top)}`;
          })
        )
      )
      .not.toEqual(before);
  });

  test("T21: overview-search-shortcut-and-clear-all", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "primera nota clave");
    await createHazeApi(getBaseUrl(), "segunda nota");

    await gotoHazeOverview(page);
    await page.evaluate(() => {
      sessionStorage.removeItem("haze.overview.filters");
      sessionStorage.removeItem("haze.overview.selection");
    });
    await page.reload();

    // Press `/` outside inputs to focus the search box
    await page.locator("body").click({ position: { x: 10, y: 120 } });
    await page.keyboard.press("/");
    const searchInput = page.locator('input[aria-label="Filtro de texto"]');
    await expect(searchInput).toBeFocused();

    // Pressing Escape removes focus from the text filter
    await page.keyboard.press("Escape");
    await expect(searchInput).not.toBeFocused();

    await page.keyboard.press("/");
    await expect(searchInput).toBeFocused();

    await searchInput.fill("clave");
    await expect(page.locator('[data-testid="filter-results-count"]')).toContainText("1 nota");
    await expect(page.locator("div[data-haze-id]")).toHaveCount(1);

    // Clear all filters via Limpiar button
    await page.locator('[data-testid="filter-clear-btn"]').click();
    await expect(searchInput).toHaveValue("");
    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);
  });

  test("T22: overview-card-unlink-manual-tag", async ({ page }) => {
    const tag = await createTagApi(getBaseUrl(), "quitar-hover");
    const haze = await createHazeApi(getBaseUrl(), "nota con tag manual", [tag.id]);

    await gotoHazeOverview(page);
    const card = page.locator(`[data-haze-id="${haze.id}"]`);
    await card.hover();
    const pill = card.locator('[data-testid="haze-card-tags"] [data-tag-source="manual"]', {
      hasText: "quitar-hover",
    });
    await pill.hover();
    await card.getByTestId(`unlink-tag-${tag.id}`).click();
    await expect(card.getByTestId(`unlink-tag-${tag.id}`)).toHaveCount(0);

    const hazes = await getHazesApi(getBaseUrl());
    const updated = hazes.find((h) => h.id === haze.id);
    expect(updated?.tags).toEqual([]);
  });

  test("T23: overview-card-add-manual-tag", async ({ page }) => {
    const existingTag = await createTagApi(getBaseUrl(), "manual-existente");
    const haze = await createHazeApi(getBaseUrl(), "nota para etiquetar desde hover");

    await gotoHazeOverview(page);
    const card = page.locator(`[data-haze-id="${haze.id}"]`);
    await card.hover();

    await card.getByTestId("card-add-tag-btn").click();
    await expect(page).toHaveURL(/\/haze$/);

    const searchInput = card.locator('input[placeholder*="tag" i]');
    await expect(searchInput).toBeFocused();
    await searchInput.fill("manual-existente");
    await searchInput.press("Enter");

    await expect(
      card.locator('[data-testid="haze-card-tags"] [data-tag-source="manual"]', {
        hasText: "manual-existente",
      })
    ).toBeVisible();

    // Create a brand new tag inline from the same popover
    await searchInput.fill("nuevo-desde-hover");
    await searchInput.press("Enter");

    await expect(
      card.locator('[data-testid="haze-card-tags"] [data-tag-source="manual"]', {
        hasText: "nuevo-desde-hover",
      })
    ).toBeVisible();

    await page.reload();
    const reloadedCard = page.locator(`[data-haze-id="${haze.id}"]`);
    await expect(
      reloadedCard.locator('[data-testid="haze-card-tags"] [data-tag-source="manual"]', {
        hasText: "manual-existente",
      })
    ).toBeVisible();
    await expect(
      reloadedCard.locator('[data-testid="haze-card-tags"] [data-tag-source="manual"]', {
        hasText: "nuevo-desde-hover",
      })
    ).toBeVisible();
    expect(existingTag.id).toBeTruthy();
  });
});
