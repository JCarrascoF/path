/**
 * Haze — Escritorios (desks).
 * Spec: docs/haze/spec/desks.md — T1–T15, 1:1.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { test, expect } from "../helpers/db-fixture";
import { getBaseUrl } from "../helpers/api";
import {
  gotoHazeOverview,
  createHazeApi,
  createTagApi,
  createProjectApi,
  getDocsByProjectId,
  toggleOverviewTag,
} from "../helpers/haze";

async function createDeskApi(baseUrl: string, name?: string) {
  const res = await fetch(`${baseUrl}/api/haze-desks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(name ? { name } : {}),
  });
  expect(res.ok).toBeTruthy();
  return (await res.json()) as { id: string; name: string | null; order: number };
}

async function createHazeInDeskApi(
  baseUrl: string,
  contentMdx: string,
  deskId: string,
  tagIds: string[] = []
) {
  const res = await fetch(`${baseUrl}/api/hazes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentMdx, deskId, tagIds }),
  });
  expect(res.ok).toBeTruthy();
  return (await res.json()) as { id: string; deskId: string };
}

test.describe("Haze — Desks", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("T1: desks-switcher-and-no-refill", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl);
    const d2 = await createDeskApi(baseUrl, "Segundo");
    await createHazeInDeskApi(baseUrl, "nota desk1 a", d1.id);
    await createHazeInDeskApi(baseUrl, "nota desk1 b", d1.id);
    await createHazeInDeskApi(baseUrl, "nota desk2", d2.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);

    const tabs = page.locator('[data-testid="desk-tab"]');
    await expect(tabs).toHaveCount(2);
    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);

    // Delete one haze from desk 1 -> desk 2 haze does NOT jump into desk 1
    const cardA = page.locator("div[data-haze-id]", { hasText: "nota desk1 a" });
    await cardA.hover();
    await cardA.getByRole("button", { name: "Borrar haze" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();

    await expect(page.locator("div[data-haze-id]")).toHaveCount(1);
    await expect(tabs).toHaveCount(2);

    // Delete last haze from desk 1 -> empty desk 1 disappears, view switches to desk 2
    const cardB = page.locator("div[data-haze-id]", { hasText: "nota desk1 b" });
    await cardB.hover();
    await cardB.getByRole("button", { name: "Borrar haze" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();

    await expect(tabs).toHaveCount(1);
    await expect(page.locator("div[data-haze-id]", { hasText: "nota desk2" })).toBeVisible();
  });

  test("T2: desks-create-and-rename", async ({ page }) => {
    const baseUrl = getBaseUrl();
    await createHazeApi(baseUrl, "nota inicial");

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(1);

    // Create new desk via +
    await page.locator('[data-testid="create-desk-btn"]').click();
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(2);

    // Rename active desk
    await page.locator('[data-testid="desk-actions-btn"]').click();
    await page.locator('[data-testid="rename-desk-btn"]').click();
    const input = page.locator('[data-testid="desk-rename-input"]');
    await input.fill("Ideas");
    await input.press("Enter");
    await expect(page.locator('[data-testid="desk-tab"]').nth(1)).toContainText("Ideas");

    // Navigate back and forth with ArrowLeft / ArrowRight and Alt+1 / Alt+2
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator('[data-testid="desk-tab"]').nth(0)).toHaveAttribute(
      "data-active",
      "true"
    );
    await expect(page.locator("div[data-haze-id]", { hasText: "nota inicial" })).toBeVisible();

    await page.keyboard.press("Alt+Digit2");
    await expect(page.locator('[data-testid="desk-tab"]').nth(1)).toHaveAttribute(
      "data-active",
      "true"
    );
    await page.keyboard.press("Alt+Digit1");
    await expect(page.locator('[data-testid="desk-tab"]').nth(0)).toHaveAttribute(
      "data-active",
      "true"
    );
  });

  test("T3: desks-move-card-and-batch", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl);
    const d2 = await createDeskApi(baseUrl, "Destino");
    await createHazeInDeskApi(baseUrl, "drag me", d1.id);
    await createHazeInDeskApi(baseUrl, "batch one", d1.id);
    await createHazeInDeskApi(baseUrl, "batch two", d1.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await expect(page.locator("div[data-haze-id]")).toHaveCount(3);

    // Drag first card onto Desk 2 tab
    const dragCard = page.locator("div[data-haze-id]", { hasText: "drag me" });
    const targetTab = page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`);
    const cardBox = await dragCard.boundingBox();
    const tabBox = await targetTab.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(tabBox).not.toBeNull();

    await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(tabBox!.x + tabBox!.width / 2, tabBox!.y + tabBox!.height / 2, {
      steps: 10,
    });
    await page.mouse.up();

    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);

    // Select remaining 2 cards and move via BatchBar
    for (const txt of ["batch one", "batch two"]) {
      const c = page.locator("div[data-haze-id]", { hasText: txt });
      await c.hover();
      await c.locator('input[type="checkbox"]').check({ force: true });
    }
    await page.locator('[data-testid="batch-move-desk-btn"]').click();
    await page.locator(`[data-testid="batch-move-desk-option"][data-desk-id="${d2.id}"]`).click();

    // Desk 1 emptied -> auto-removed, now on Destino with 3 cards
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(1);
    await expect(page.locator("div[data-haze-id]")).toHaveCount(3);
  });

  test("T4: desks-overflow-to-new-desk", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl);
    const d2 = await createDeskApi(baseUrl, "Extra");
    // Fill d1 with enough tall cards so it is at capacity and adding another overflows 800px viewport
    for (let i = 1; i <= 9; i++) {
      await createHazeInDeskApi(
        baseUrl,
        `Card llena ${i}\nLínea 2 de relleno\nLínea 3 de relleno\nLínea 4 de relleno`,
        d1.id
      );
    }
    await createHazeInDeskApi(baseUrl, "Card que desborda", d2.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`).click();
    const overflowCard = page.locator("div[data-haze-id]", { hasText: "Card que desborda" });
    await expect(overflowCard).toBeVisible();
    const d1Tab = page.locator(`[data-testid="desk-tab"][data-desk-id="${d1.id}"]`);
    const cardBox = await overflowCard.locator("p").boundingBox();
    const tabBox = await d1Tab.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(tabBox).not.toBeNull();
    await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(tabBox!.x + tabBox!.width / 2, tabBox!.y + tabBox!.height / 2, {
      steps: 10,
    });
    await page.mouse.up();

    // Since d1 is full, it creates a new desk at the end rather than overflowing d1
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(2);
    const allTabs = page.locator('[data-testid="desk-tab"]');
    await expect(allTabs.nth(0)).toContainText("9");
    await expect(allTabs.nth(1)).toContainText("1");
  });

  test("T5: desks-filtered-mode-override-and-restore", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const tag = await createTagApi(baseUrl, "foco");
    const d1 = await createDeskApi(baseUrl, "Mesa A");
    const d2 = await createDeskApi(baseUrl, "Mesa B");
    await createHazeInDeskApi(baseUrl, "uno foco", d1.id, [tag.id]);
    await createHazeInDeskApi(baseUrl, "uno sin", d1.id);
    await createHazeInDeskApi(baseUrl, "dos foco", d2.id, [tag.id]);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-mode",
      "custom"
    );

    await toggleOverviewTag(page, "foco");
    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-mode",
      "temporal"
    );
    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);
    await expect(page.locator('[data-testid="filtered-desk-thumbnail"]')).toHaveCount(2);
    await expect(
      page.locator(`[data-testid="filtered-desk-thumbnail"][data-desk-id="${d1.id}"] [data-testid="desk-match-badge"]`)
    ).toHaveText("1");

    // Drag filtered card "uno foco" onto Mesa B thumbnail without leaving filtered mode
    const filteredCard = page.locator("div[data-haze-id]", { hasText: "uno foco" });
    const d2Thumb = page.locator(`[data-testid="filtered-desk-thumbnail"][data-desk-id="${d2.id}"]`);
    const fBox = await filteredCard.locator("p").boundingBox();
    const tBox = await d2Thumb.boundingBox();
    expect(fBox).not.toBeNull();
    expect(tBox).not.toBeNull();
    await page.mouse.move(fBox!.x + fBox!.width / 2, fBox!.y + fBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(tBox!.x + tBox!.width / 2, tBox!.y + tBox!.height / 2, { steps: 10 });
    await page.mouse.up();

    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-mode",
      "temporal"
    );
    await expect(
      page.locator(`[data-testid="filtered-desk-thumbnail"][data-desk-id="${d2.id}"] [data-testid="desk-match-badge"]`)
    ).toHaveText("2");

    // Restore custom desks
    await page.locator('[data-testid="restore-desks-btn"]').click();
    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-mode",
      "custom"
    );
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(2);
  });

  test("T6: desks-cross-desk-selection", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl, "Uno");
    const d2 = await createDeskApi(baseUrl, "Dos");
    await createHazeInDeskApi(baseUrl, "sel uno", d1.id);
    await createHazeInDeskApi(baseUrl, "sel dos", d2.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    const c1 = page.locator("div[data-haze-id]", { hasText: "sel uno" });
    await c1.hover();
    await c1.locator('input[type="checkbox"]').check();

    // Switch to desk 2 and select second haze
    await page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`).click();
    const c2 = page.locator("div[data-haze-id]", { hasText: "sel dos" });
    await c2.hover();
    await c2.locator('input[type="checkbox"]').check();

    await expect(page.locator('[data-testid="batch-other-desks-count"]')).toBeVisible();
    await page.getByRole("button", { name: "Merge" }).click();

    // Merged into 1 haze, empty desk cleaned up
    await expect(page.locator("div[data-haze-id]")).toHaveCount(1);
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(1);
  });

  test("T7: desks-merge-and-ground-desk", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const proj = await createProjectApi(baseUrl, "Proyecto Desk");
    const d1 = await createDeskApi(baseUrl, "A");
    const d2 = await createDeskApi(baseUrl, "B");
    const d3 = await createDeskApi(baseUrl, "C");
    await createHazeInDeskApi(baseUrl, "haze A", d1.id);
    await createHazeInDeskApi(baseUrl, "haze B", d2.id);
    await createHazeInDeskApi(baseUrl, "haze C", d3.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(3);

    // Select desks A and B and merge
    const tabs = page.locator('[data-testid="desk-tab"]');
    await tabs.nth(0).hover();
    await tabs.nth(0).locator('[data-testid="desk-select-checkbox"]').click();
    await tabs.nth(1).hover();
    await tabs.nth(1).locator('[data-testid="desk-select-checkbox"]').click();
    await page.locator('[data-testid="merge-desks-btn"]').click();

    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(2);
    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);

    // Ground the remaining active desk
    await page.locator('[data-testid="desk-actions-btn"]').click();
    await page.locator('[data-testid="ground-desk-btn"]').click();
    await page.getByText("Proyecto Desk").click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();

    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(1);
    const docs = await getDocsByProjectId(baseUrl, proj.id);
    expect(docs.length).toBe(2);
  });

  test("T8: desks-new-haze-landing-and-tag-group", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const tagAlpha = await createTagApi(baseUrl, "alpha");
    const tagBeta = await createTagApi(baseUrl, "beta");
    const tagGamma = await createTagApi(baseUrl, "gamma");
    const d1 = await createDeskApi(baseUrl, "D1");
    const d2 = await createDeskApi(baseUrl, "D2");
    await createHazeInDeskApi(baseUrl, "d1 alpha", d1.id, [tagAlpha.id]);
    await createHazeInDeskApi(baseUrl, "d2 beta 1", d2.id, [tagBeta.id, tagGamma.id]);
    await createHazeInDeskApi(baseUrl, "d2 beta 2", d2.id, [tagBeta.id, tagGamma.id]);
    await createHazeInDeskApi(baseUrl, "d2 beta 3", d2.id, [tagBeta.id]);
    await createHazeInDeskApi(baseUrl, "sin etiqueta", d1.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);

    // Filter by beta (most matches are in D2), then create a new haze -> lands in D2
    await toggleOverviewTag(page, "beta");
    await page.locator('button[aria-label="Nuevo haze"]').click();
    await page.waitForURL("**/haze/capture");
    const editor = page.locator('[contenteditable="true"]').first();
    await editor.click();
    await editor.fill("nueva idea en beta");
    await page.waitForTimeout(700);
    await page.keyboard.press("Escape");
    await page.waitForURL("**/haze");

    await page.locator('[data-testid="restore-desks-btn"]').click();
    await page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`).click();
    await expect(page.locator("div[data-haze-id]", { hasText: "nueva idea en beta" })).toBeVisible();

    // Reorder all desks by tag proximity from FiltersBar
    await page.locator('[data-testid="haze-reorder-menu-btn"]').click();
    await page.locator('[data-testid="haze-reorder-all-btn"]').click();
    await page.getByRole("button", { name: "Reordenar todos los escritorios", exact: true }).click();

    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(3);
    const deskNames = await page.locator('[data-testid="desk-tab"]').allInnerTexts();
    expect(deskNames.some((t) => t.includes("beta · gamma"))).toBe(true);
    expect(deskNames.some((t) => t.includes("Varios"))).toBe(true);
    expect(deskNames.some((t) => t.includes("Sin tag"))).toBe(true);
  });

  test("T9: desks-collapse-and-auto-expand-on-drag", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl, "Origen");
    const d2 = await createDeskApi(baseUrl, "Destino");
    await createHazeInDeskApi(baseUrl, "nota movible", d1.id);
    await createHazeInDeskApi(baseUrl, "nota fija", d2.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await page.locator('[data-testid="toggle-desks-collapse-btn"]').click();
    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-collapsed",
      "true"
    );

    // Start dragging card -> desk switcher auto-expands
    const card = page.locator("div[data-haze-id]", { hasText: "nota movible" });
    const cardBox = await card.boundingBox();
    expect(cardBox).not.toBeNull();
    const startX = cardBox!.x + cardBox!.width / 2;
    const startY = cardBox!.y + cardBox!.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 30, startY + 30, { steps: 5 });

    await expect(page.locator('[data-testid="desk-switcher"]')).toHaveAttribute(
      "data-collapsed",
      "false"
    );

    const targetTab = page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`);
    const tabBox = await targetTab.boundingBox();
    expect(tabBox).not.toBeNull();
    await page.mouse.move(tabBox!.x + tabBox!.width / 2, tabBox!.y + tabBox!.height / 2, {
      steps: 5,
    });
    await page.mouse.up();

    await expect(page.locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`)).toContainText("2");
  });

  test("T10: desks-paper-drag-and-smart-settle", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl, "Mesa");
    await createHazeInDeskApi(baseUrl, "papel alfa", d1.id);
    await createHazeInDeskApi(baseUrl, "papel beta", d1.id);
    await createHazeInDeskApi(baseUrl, "papel gamma", d1.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);

    const alfa = page.locator("div[data-haze-id]", { hasText: "papel alfa" });
    const beta = page.locator("div[data-haze-id]", { hasText: "papel beta" });
    const gamma = page.locator("div[data-haze-id]", { hasText: "papel gamma" });

    const betaBefore = await beta.boundingBox();
    const gammaBefore = await gamma.boundingBox();
    const alfaBefore = await alfa.boundingBox();
    expect(alfaBefore && betaBefore && gammaBefore).toBeTruthy();

    // Drag papel alfa toward top-left corner -> other papers must stay put
    await page.mouse.move(
      alfaBefore!.x + alfaBefore!.width / 2,
      alfaBefore!.y + alfaBefore!.height - 16
    );
    await page.mouse.down();
    await page.mouse.move(60, 140, { steps: 6 });
    await page.mouse.up();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);

    const alfaAfter = await alfa.boundingBox();
    const betaAfter = await beta.boundingBox();
    const gammaAfter = await gamma.boundingBox();
    expect(alfaAfter!.x).toBeLessThan(120);
    expect(Math.abs(betaAfter!.x - betaBefore!.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(gammaAfter!.x - gammaBefore!.x)).toBeLessThanOrEqual(8);

    // Reload -> persisted position survives
    await page.reload();
    await page.waitForTimeout(200);
    const alfaReloaded = await page.locator("div[data-haze-id]", { hasText: "papel alfa" }).boundingBox();
    expect(Math.abs(alfaReloaded!.x - alfaAfter!.x)).toBeLessThanOrEqual(8);

    // Drag papel beta right on top of papel alfa -> Smart Settle avoids overlap when space is free
    const betaCur = await page.locator("div[data-haze-id]", { hasText: "papel beta" }).boundingBox();
    await page.mouse.move(betaCur!.x + betaCur!.width / 2, betaCur!.y + betaCur!.height - 16);
    await page.mouse.down();
    await page.mouse.move(
      alfaReloaded!.x + alfaReloaded!.width / 2,
      alfaReloaded!.y + alfaReloaded!.height / 2,
      { steps: 6 }
    );
    await page.mouse.up();
    await page.waitForTimeout(300);

    const betaSettled = await page.locator("div[data-haze-id]", { hasText: "papel beta" }).boundingBox();
    const overlapX = Math.max(
      0,
      Math.min(alfaReloaded!.x + alfaReloaded!.width, betaSettled!.x + betaSettled!.width) -
        Math.max(alfaReloaded!.x, betaSettled!.x)
    );
    const overlapY = Math.max(
      0,
      Math.min(alfaReloaded!.y + alfaReloaded!.height, betaSettled!.y + betaSettled!.height) -
        Math.max(alfaReloaded!.y, betaSettled!.y)
    );
    expect(overlapX * overlapY).toBe(0);

    // Click Reordenar -> clears manual positions back to automatic layout
    await page.locator('[data-testid="haze-reorder-btn"]').click();
    await page.waitForTimeout(250);
    const alfaReset = await page.locator("div[data-haze-id]", { hasText: "papel alfa" }).boundingBox();
    expect(alfaReset!.x).not.toEqual(alfaReloaded!.x);
  });

  test("T11: desks-auto-split-overflow", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const initialRes = await fetch(`${baseUrl}/api/haze-desks`);
    const desks = (await initialRes.json()) as { id: string; name: string | null; hazeCount: number }[];
    const d1 = desks[0];

    await page.setViewportSize({ width: 1024, height: 640 });

    // Create 18 untagged hazes in Desk 1 (newest is overflow item 18)
    for (let i = 1; i <= 18; i++) {
      await createHazeInDeskApi(baseUrl, `overflow item ${i}`, d1.id);
    }

    await gotoHazeOverview(page);

    const tabs = page.locator('[data-testid="desk-tab"]');
    await expect(async () => {
      expect(await tabs.count()).toBeGreaterThan(1);
    }).toPass({ timeout: 10000 });

    const splitCount = await tabs.count();

    // Newest haze is placed on Desk 1
    await expect(page.locator("div[data-haze-id]", { hasText: "overflow item 18" })).toBeVisible();

    // Persisted in DB across reload
    await page.reload();
    await expect(tabs).toHaveCount(splitCount);

    const updatedRes = await fetch(`${baseUrl}/api/haze-desks`);
    const updatedDesks = (await updatedRes.json()) as {
      id: string;
      name: string | null;
      hazeCount: number;
    }[];
    const totalHazes = updatedDesks.reduce((sum, d) => sum + d.hazeCount, 0);
    expect(totalHazes).toBe(18);
    expect(updatedDesks.every((d) => d.name === null)).toBe(true);

    // Tagged hazes on a named desk split into `<nombre> (2)`, `<nombre> (3)`…
    const named = await createDeskApi(baseUrl, "Trabajo");
    const tag = await createTagApi(baseUrl, "foco");
    for (let i = 1; i <= 18; i++) {
      await createHazeInDeskApi(baseUrl, `trabajo item ${i}`, named.id, [tag.id]);
    }

    await gotoHazeOverview(page);
    await expect(async () => {
      expect(await tabs.count()).toBeGreaterThan(splitCount);
    }).toPass({ timeout: 10000 });

    // Newest tagged haze stays on the named source desk
    await page.locator(`[data-testid="desk-tab"][data-desk-id="${named.id}"]`).click();
    await expect(page.locator("div[data-haze-id]", { hasText: "trabajo item 18" })).toBeVisible();

    const afterRes = await fetch(`${baseUrl}/api/haze-desks`);
    const afterDesks = (await afterRes.json()) as {
      id: string;
      name: string | null;
      hazeCount: number;
    }[];
    const namedDesks = afterDesks.filter(
      (d) => d.name === "Trabajo" || d.name?.startsWith("Trabajo (")
    );
    expect(namedDesks.length).toBeGreaterThan(1);
    expect(namedDesks.some((d) => d.name === "Trabajo (2)")).toBe(true);
    expect(namedDesks.reduce((sum, d) => sum + d.hazeCount, 0)).toBe(18);
  });

  test("T12: desks-freeze-remaining-on-remove", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const d1 = await createDeskApi(baseUrl, "Mesa");
    const d2 = await createDeskApi(baseUrl, "Destino");
    // Filler haze so d2 survives cleanupEmptyDesks (empty desks are auto-removed)
    await createHazeInDeskApi(baseUrl, "destino filler", d2.id);
    await createProjectApi(baseUrl, "Ground");
    await createHazeInDeskApi(baseUrl, "freeze a", d1.id);
    await createHazeInDeskApi(baseUrl, "freeze b", d1.id);
    await createHazeInDeskApi(baseUrl, "freeze c", d1.id);
    await createHazeInDeskApi(baseUrl, "freeze d", d1.id);
    await createHazeInDeskApi(baseUrl, "freeze e", d1.id);

    await gotoHazeOverview(page);
    await page.waitForTimeout(200);
    await expect(page.locator("div[data-haze-id]")).toHaveCount(5);

    const cardA = page.locator("div[data-haze-id]", { hasText: "freeze a" });
    const cardB = page.locator("div[data-haze-id]", { hasText: "freeze b" });
    const cardC = page.locator("div[data-haze-id]", { hasText: "freeze c" });
    const cardD = page.locator("div[data-haze-id]", { hasText: "freeze d" });
    const cardE = page.locator("div[data-haze-id]", { hasText: "freeze e" });

    const boxD = await cardD.boundingBox();
    const boxE = await cardE.boundingBox();
    expect(boxD && boxE).toBeTruthy();

    // Delete "freeze a" -> remaining papers keep their spot (no reflow)
    await cardA.hover();
    await cardA.getByRole("button", { name: "Borrar haze" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
    await expect(page.locator("div[data-haze-id]")).toHaveCount(4);
    await page.waitForTimeout(300);

    // Ground "freeze b" -> same freeze guarantee for the remaining cards
    await cardB.hover();
    await cardB.locator("button", { hasText: "Ground" }).click();
    const projectInput = page.locator('input[aria-label="Buscar proyecto"]');
    await projectInput.waitFor({ state: "visible", timeout: 5000 });
    await projectInput.fill("Ground");
    await page
      .locator("[data-testid='project-picker-list'] button", { hasText: "Ground" })
      .first()
      .click();
    const groundRes = page.waitForResponse(
      (r) => r.url().includes("/ground") && r.request().method() === "POST" && r.ok()
    );
    await page.locator("button", { hasText: "Confirmar" }).last().click();
    await groundRes;
    await expect(page.locator("div[data-haze-id]")).toHaveCount(3);
    await page.waitForTimeout(300);

    // Move "freeze c" to Destino via drag & drop over its miniatura
    const tabBox = await page
      .locator(`[data-testid="desk-tab"][data-desk-id="${d2.id}"]`)
      .boundingBox();
    const boxC = await cardC.boundingBox();
    expect(tabBox && boxC).toBeTruthy();
    await page.mouse.move(boxC!.x + boxC!.width / 2, boxC!.y + boxC!.height / 2);
    await page.mouse.down();
    await page.mouse.move(tabBox!.x + tabBox!.width / 2, tabBox!.y + tabBox!.height / 2, {
      steps: 10,
    });
    await page.mouse.up();
    await expect(page.locator("div[data-haze-id]")).toHaveCount(2);
    await page.waitForTimeout(300);

    // d and e never moved during the three removal operations
    const boxDNow = await cardD.boundingBox();
    const boxENow = await cardE.boundingBox();
    expect(boxDNow && boxENow).toBeTruthy();
    expect(Math.abs(boxDNow!.x - boxD!.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(boxDNow!.y - boxD!.y)).toBeLessThanOrEqual(8);
    expect(Math.abs(boxENow!.x - boxE!.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(boxENow!.y - boxE!.y)).toBeLessThanOrEqual(8);

    // Reload -> frozen positions survive
    await page.reload();
    await page.waitForTimeout(200);
    const dReloaded = await page
      .locator("div[data-haze-id]", { hasText: "freeze d" })
      .boundingBox();
    const eReloaded = await page
      .locator("div[data-haze-id]", { hasText: "freeze e" })
      .boundingBox();
    expect(dReloaded && eReloaded).toBeTruthy();
    expect(Math.abs(dReloaded!.x - boxD!.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(dReloaded!.y - boxD!.y)).toBeLessThanOrEqual(8);
    expect(Math.abs(eReloaded!.x - boxE!.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(eReloaded!.y - boxE!.y)).toBeLessThanOrEqual(8);
  });

  test("T13: desks-regroup-min-size-and-decision-model", async ({ page }) => {
    const baseUrl = getBaseUrl();
    const tagDev = await createTagApi(baseUrl, "dev");
    const tagApi = await createTagApi(baseUrl, "api");
    const tagHumor = await createTagApi(baseUrl, "humor");
    const tagViajes = await createTagApi(baseUrl, "viajes");
    const tagM1 = await createTagApi(baseUrl, "m1");
    const tagM2 = await createTagApi(baseUrl, "m2");
    const tagM3 = await createTagApi(baseUrl, "m3");
    const tagSolo = await Promise.all(
      ["solo-a", "solo-b", "solo-c", "solo-d", "solo-e", "solo-f"].map((n) =>
        createTagApi(baseUrl, n)
      )
    );

    const d1 = await createDeskApi(baseUrl, "Inicial");
    // Main cluster: 3 hazes pairwise Jaccard 3/5
    await createHazeInDeskApi(baseUrl, "dev note 1", d1.id, [
      tagDev.id,
      tagApi.id,
      tagM1.id,
      tagM2.id,
    ]);
    await createHazeInDeskApi(baseUrl, "dev note 2", d1.id, [
      tagDev.id,
      tagApi.id,
      tagM1.id,
      tagM3.id,
    ]);
    await createHazeInDeskApi(baseUrl, "dev note 3", d1.id, [
      tagDev.id,
      tagApi.id,
      tagM2.id,
      tagM3.id,
    ]);
    // Small singleton clusters: Jaccard 1/7 vs main members (no >= 0.2 edge),
    // but share `dev` with the main desk -> absorbed via shared tag, no own desk
    await createHazeInDeskApi(baseUrl, "dev solo a", d1.id, [
      tagDev.id,
      tagSolo[0].id,
      tagSolo[1].id,
      tagSolo[2].id,
    ]);
    await createHazeInDeskApi(baseUrl, "dev solo b", d1.id, [
      tagDev.id,
      tagSolo[3].id,
      tagSolo[4].id,
      tagSolo[5].id,
    ]);
    await createHazeInDeskApi(baseUrl, "chiste sobre software", d1.id, [tagHumor.id]);
    await createHazeInDeskApi(baseUrl, "nota de viajes", d1.id, [tagViajes.id]);
    await createHazeInDeskApi(baseUrl, "sin etiqueta", d1.id);

    const getDesks = async () => {
      const res = await fetch(`${baseUrl}/api/haze-desks`);
      expect(res.ok).toBeTruthy();
      return (await res.json()) as { name: string | null; hazeCount: number }[];
    };

    const runGroupByTags = async () => {
      const res = await fetch(`${baseUrl}/api/haze-desks/group-by-tags`, { method: "POST" });
      expect(res.ok).toBeTruthy();
    };

    // 1. Deterministic mode (no decision model active): no 1-haze desks for niche/minor tags
    await fetch(`${baseUrl}/api/auto-tag/config`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jevEnabled: false }),
    });

    try {
      await runGroupByTags();
      const detDesks = await getDesks();
      expect(detDesks.map((d) => [d.name, d.hazeCount])).toEqual([
        ["api · dev", 5],
        ["Varios", 2],
        ["Sin tag", 1],
      ]);

      // 2. Decision model active: routes "chiste sobre software" into the main desk
      let shouldFail = false;
      const mockServer = http.createServer((req, res) => {
        if (req.url === "/v1/models") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ data: [{ id: "mock-jev" }] }));
          return;
        }
        if (req.url === "/v1/systemone" && req.method === "POST") {
          if (shouldFail) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "boom" }));
            return;
          }
          let body = "";
          req.on("data", (chunk) => {
            body += chunk;
          });
          req.on("end", () => {
            const parsed = JSON.parse(body) as {
              state?: string;
              questions?: Record<string, unknown>;
            };
            const qIds = Object.keys(parsed.questions ?? {});
            const p = parsed.state?.includes("chiste sobre software") ? 0.95 : 0.1;
            const answers = Object.fromEntries(qIds.map((id) => [id, { type: "noul", noul: p }]));
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ answers }));
          });
          return;
        }
        res.writeHead(404);
        res.end();
      });

      await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
      const { port } = mockServer.address() as AddressInfo;

      try {
        const cfgRes = await fetch(`${baseUrl}/api/auto-tag/config`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jevEnabled: true,
            jevUrl: `http://127.0.0.1:${port}`,
            jevModel: "mock-jev",
            jevProtocol: "systemone",
            thresholdAuto: 0.75,
          }),
        });
        expect(cfgRes.ok).toBeTruthy();

        await runGroupByTags();
        const aiDesks = await getDesks();
        expect(aiDesks.map((d) => [d.name, d.hazeCount])).toEqual([
          ["api · dev", 6],
          ["Varios", 1],
          ["Sin tag", 1],
        ]);

        // 3. Decision model error -> graceful deterministic fallback, no haze loss
        shouldFail = true;
        await runGroupByTags();
        const fallbackDesks = await getDesks();
        expect(fallbackDesks.map((d) => [d.name, d.hazeCount])).toEqual([
          ["api · dev", 5],
          ["Varios", 2],
          ["Sin tag", 1],
        ]);
      } finally {
        await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      }
    } finally {
      await fetch(`${baseUrl}/api/auto-tag/config`, { method: "DELETE" });
    }

    // UI shows the resulting consolidated desks
    await gotoHazeOverview(page);
    await expect(page.locator('[data-testid="desk-tab"]')).toHaveCount(3);
  });

  test("T14: desks-regroup-absorption-most-tags-tie-largest", async () => {
    const baseUrl = getBaseUrl();
    const aCore = await createTagApi(baseUrl, "a-core");
    const aSecond = await createTagApi(baseUrl, "a-second");
    const aThird = await createTagApi(baseUrl, "a-third");
    const auTags = await Promise.all(
      ["au-1", "au-2", "au-3", "au-4", "au-5", "au-6"].map((n) =>
        createTagApi(baseUrl, n)
      )
    );
    const avTags = await Promise.all(
      ["av-1", "av-2"].map((n) => createTagApi(baseUrl, n))
    );
    const bCore = await createTagApi(baseUrl, "b-core");
    const bSecond = await createTagApi(baseUrl, "b-second");
    const bUniques = await Promise.all(
      ["bu-1", "bu-2", "bu-3", "bu-4", "bu-5", "bu-6", "bu-7"].map((n) =>
        createTagApi(baseUrl, n)
      )
    );
    const mUniques = await Promise.all(
      ["m1", "m2", "m3"].map((n) => createTagApi(baseUrl, n))
    );
    const tUniques = await Promise.all(
      ["t1", "t2", "t3"].map((n) => createTagApi(baseUrl, n))
    );

    const d1 = await createDeskApi(baseUrl, "Inicial");
    // Main cluster A (8 hazes) and main cluster B (7 hazes): A is the larger desk,
    // but B's shared tags (b-core, b-second) have higher frequency than A's
    // (a-core, a-second), so a freqSum-based pick would choose B.
    for (let i = 0; i < 4; i++) {
      await createHazeInDeskApi(baseUrl, `a note xyz ${i + 1}`, d1.id, [
        aCore.id,
        aSecond.id,
        aThird.id,
        auTags[i].id,
      ]);
    }
    for (let i = 0; i < 2; i++) {
      await createHazeInDeskApi(baseUrl, `a note xy ${i + 1}`, d1.id, [
        aCore.id,
        aSecond.id,
        auTags[4 + i].id,
      ]);
    }
    for (let i = 0; i < 2; i++) {
      await createHazeInDeskApi(baseUrl, `a note z ${i + 1}`, d1.id, [
        aThird.id,
        avTags[i].id,
      ]);
    }
    for (let i = 0; i < 7; i++) {
      await createHazeInDeskApi(baseUrl, `b note ${i + 1}`, d1.id, [
        bCore.id,
        bSecond.id,
        bUniques[i].id,
      ]);
    }
    // Small haze sharing 2 tags with B and 1 with A -> absorbed into B (most tags),
    // even though A is the larger desk.
    await createHazeInDeskApi(baseUrl, "small toward b", d1.id, [
      bCore.id,
      bSecond.id,
      aCore.id,
      ...mUniques.map((t) => t.id),
    ]);
    // Small haze sharing 2 tags with A and 2 with B -> tie on shared tags,
    // absorbed into A (larger), not into B (higher freqSum).
    await createHazeInDeskApi(baseUrl, "small tie", d1.id, [
      aCore.id,
      aSecond.id,
      bCore.id,
      bSecond.id,
      ...tUniques.map((t) => t.id),
    ]);

    const getDesks = async () => {
      const res = await fetch(`${baseUrl}/api/haze-desks`);
      expect(res.ok).toBeTruthy();
      return (await res.json()) as { name: string | null; hazeCount: number }[];
    };

    // Deterministic mode (no decision model active)
    await fetch(`${baseUrl}/api/auto-tag/config`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jevEnabled: false }),
    });

    try {
      const res = await fetch(`${baseUrl}/api/haze-desks/group-by-tags`, {
        method: "POST",
      });
      expect(res.ok).toBeTruthy();
      const desks = await getDesks();
      expect(desks.map((d) => [d.name, d.hazeCount])).toEqual([
        ["a-core · a-second", 9],
        ["b-core · b-second", 8],
      ]);
    } finally {
      await fetch(`${baseUrl}/api/auto-tag/config`, { method: "DELETE" });
    }
  });

  test("T15: desks-group-by-tags-on-empty-db-keeps-default-desk", async () => {
    const baseUrl = getBaseUrl();

    // No hazes and no desks in the database yet
    const res = await fetch(`${baseUrl}/api/haze-desks/group-by-tags`, {
      method: "POST",
    });
    expect(res.ok).toBeTruthy();

    const after = await fetch(`${baseUrl}/api/haze-desks`);
    expect(after.ok).toBeTruthy();
    const desks = (await after.json()) as { name: string | null; hazeCount: number }[];
    expect(desks.map((d) => [d.name, d.hazeCount])).toEqual([[null, 0]]);
  });
});
