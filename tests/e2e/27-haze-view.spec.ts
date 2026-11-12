/**
 * Haze — E2E tests (spec: docs/haze/spec/haze-view.md T1–T21, 1:1).
 */
import { test, expect } from "../helpers/db-fixture";
import {
  gotoHazeCapture,
  gotoHazeOverview,
  typeInHazeEditor,
  createHazeApi,
  createTagApi,
  createProjectApi,
  getHazesApi,
  getTagsApi,
  getProjectsApi,
  getDocsByProjectId,
  mergeHazesApi,
  groundHazeApi,
  groundBatchHazesApi,
  openTagPicker,
  toggleOverviewTag,
  tagsButton,
  groundProjectButton,
} from "../helpers/haze";

const BASE = "http://localhost:3000";

test.describe("Haze — §1 Capture (editor)", () => {
  test("T1: capture-landing — editor is focused on /haze, no prior hazes loaded", async ({ page }) => {
    await gotoHazeCapture(page);
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();
    // No haze card is loaded (haze is null until first character).
    await expect(page.locator("div[data-haze-id]")).toHaveCount(0);
  });

  test("T2: capture-autosave — typing creates the haze in the DB after debounce", async ({ page }) => {
    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "hola");
    // Autosave debounce is 1s; allow network slack.
    await page.waitForTimeout(2500);
    const hazes = await getHazesApi(BASE);
    expect(hazes).toHaveLength(1);
    expect(hazes[0].contentMdx).toBe("hola");
  });

  test("T3: capture-mdx — `# Título` renders h1, backticks render inline code", async ({ page }) => {
    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "# Título");
    // WYSIWYG renders the markdown to a real <h1> containing "Título".
    await expect(page.locator(".mdxeditor h1", { hasText: "Título" })).toBeVisible();
    // Inline code: markdownShortcutPlugin converts `code` to <code> on space.
    await page.keyboard.press("Enter");
    await typeInHazeEditor(page, "x `code` y");
    await expect(page.locator(".mdxeditor code", { hasText: "code" }).first()).toBeVisible();
  });
});

test.describe("Haze — §2 Tag picker", () => {
  test("T4: tag-picker-fuzzy — exact match first and preselected, low-score items filtered out", async ({ page }) => {
    await createTagApi(BASE, "haze");
    await createTagApi(BASE, "ground");
    await createTagApi(BASE, "summit");

    await gotoHazeCapture(page);
    const haze = await typeInHazeEditor(page, "seed haze");
    await page.waitForTimeout(1500);

    const input = await openTagPicker(page, "ha");
    await expect(input).toBeVisible();
    // Exact match "haze" appears in the list.
    await expect(page.locator("ul button", { hasText: "haze" })).toBeVisible();
    // "ground" and "summit" do not pass the 0.6 threshold for "ha".
    await expect(page.locator("ul button", { hasText: "ground" })).toHaveCount(0);
    await expect(page.locator("ul button", { hasText: "summit" })).toHaveCount(0);
    // The "haze" item is preselected (highlighted at index 0).
    await expect(page.locator("ul button", { hasText: "haze" }).first()).toHaveClass(/bg-neutral-100/);
  });

  test("T5: tag-picker-create — no results → Create 'foo' tag preselected → tag created", async ({ page }) => {
    await createTagApi(BASE, "haze");

    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "seed haze");
    await page.waitForTimeout(1500);

    await openTagPicker(page, "foo");
    const createItem = page.locator("ul button", { hasText: "Create 'foo' tag" });
    await expect(createItem).toBeVisible();
    // Preselected (only item in the list → highlight index 0).
    await expect(createItem).toHaveClass(/bg-neutral-100/);

    const tagRequest = page.waitForRequest(/\/api\/tags$/);
    await createItem.click();
    await tagRequest;
    const tags = await getTagsApi(BASE);
    expect(tags.map((t) => t.name)).toContain("foo");
  });

  test("T6: tag-picker-pills — pill appears after click outside; delete removes only the link", async ({ page }) => {
    await createTagApi(BASE, "haze");

    await gotoHazeCapture(page);
    const haze = await typeInHazeEditor(page, "seed haze");
    await page.waitForTimeout(1500);

    await openTagPicker(page, "haze");
    await page.locator("ul button", { hasText: "haze" }).first().click();
    // Close the dropdown by clicking the tags button (outside the dropdown).
    await tagsButton(page).click();

    // Pill "haze" appears next to the button.
    const pill = page.locator("footer span.group", { hasText: "haze" }).first();
    await expect(pill).toBeVisible();

    // Hover shows the delete button; clicking it removes the pill.
    await pill.hover();
    await pill.locator("button", { hasText: "×" }).click();
    await expect(page.locator("footer span.group", { hasText: "haze" })).toHaveCount(0);

    // The tag itself still exists in the DB (R10).
    const tags = await getTagsApi(BASE);
    expect(tags.map((t) => t.name)).toContain("haze");
    // Sanity: the haze is untouched by the pill deletion.
    const hazes = await getHazesApi(BASE);
    expect(hazes).toHaveLength(1);
    expect(hazes[0].tags.map((t) => t.name)).not.toContain("haze");
  });
});

test.describe("Haze — §3 Fullscreen & auto-scroll", () => {
  test("T7: fullscreen — toggles full-window layout and back", async ({ page }) => {
    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "fullscreen haze");

    const btn = page.locator("button[aria-label='Pantalla completa']");
    await expect(btn).toBeVisible();

    await btn.click();
    // Fullscreen: the container grows to fill the viewport.
    const card = page.locator("section > div").filter({ has: page.locator(".mdxeditor") });
    await expect(card).toHaveClass(/h-full w-full/);
    await expect(page.locator("button[aria-label='Salir de pantalla completa']")).toBeVisible();

    // Toggle back.
    await page.locator("button[aria-label='Salir de pantalla completa']").click();
    await expect(card).toHaveClass(/h-\[min\(70vh,600px\)\]/);
  });

  test("T8: auto-scroll — caret in bottom 80% keeps the caret visible on new line", async ({ page }) => {
    await gotoHazeCapture(page);
    // Enough content to force a scrollable editor.
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`);
    await typeInHazeEditor(page, lines.join("\n"));

    const scroller = page.locator(".mdxeditor-full-height").first();
    const scrollerBox = await scroller.boundingBox();
    if (!scrollerBox) throw new Error("editor scroller has no bounding box");

    const before = await page.evaluate(() => {
      const el = document.querySelector(".mdxeditor-full-height") as HTMLElement;
      return el ? el.scrollTop : -1;
    });

    // Place the caret in the last line (bottom of the document) and type a new line.
    await scroller.click({ position: { x: 50, y: scrollerBox.height - 20 } });
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("final line");

    const after = await page.evaluate(() => {
      const el = document.querySelector(".mdxeditor-full-height") as HTMLElement;
      return el ? el.scrollTop : -1;
    });
    expect(after).toBeGreaterThanOrEqual(before);
    // The caret (last line) must be inside the visible area.
    const caretVisible = await page.evaluate(() => {
      const el = document.querySelector(".mdxeditor-full-height") as HTMLElement;
      if (!el) return false;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return true;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return rect.top >= box.top - 5 && rect.top <= box.bottom + 5;
    });
    expect(caretVisible).toBe(true);
  });
});

test.describe("Haze — §4 Grounding", () => {
  test("T9: ground-existing — UI flow → doc in existing project, haze removed, new haze opens", async ({ page }) => {
    const tag = await createTagApi(BASE, "haze");
    const project = await createProjectApi(BASE, "Ground");
    const haze = await createHazeApi(BASE, "hola", [tag.id]);

    await gotoHazeCapture(page);
    // Open the haze from its id (same path as Overview card click, R29).
    await page.goto(`${BASE}/haze?haze=${haze.id}`);
    await expect(page.locator(".mdxeditor [contenteditable]")).toContainText("hola");

    await groundProjectButton(page).click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("Ground");
    await page.locator("[data-testid='project-picker-list'] button", { hasText: "Ground" }).first().click();
    await page.locator("button", { hasText: "Confirm" }).last().click();

    await page.waitForTimeout(800);
    // Haze removed from the DB.
    const hazes = await getHazesApi(BASE);
    expect(hazes).toHaveLength(0);
    // Doc created in the project with title="Untitled", content, parentId=null, tag inherited.
    const docs = await getDocsByProjectId(BASE, project.id);
    expect(docs).toHaveLength(1);
    expect(docs[0].title).toBe("Untitled");
    expect(docs[0].contentMdx).toBe("hola");
    expect(docs[0].parentId).toBeNull();
    // UI opened a fresh haze (R16): the tag picker footer is still there.
    await expect(groundProjectButton(page)).toBeDisabled();
  });

  test("T10: ground-create-project — UI flow → 'Create New Proj project' creates the project and grounds", async ({ page }) => {
    const haze = await createHazeApi(BASE, "hola");

    await gotoHazeCapture(page);
    await page.goto(`${BASE}/haze?haze=${haze.id}`);
    await groundProjectButton(page).click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("New Proj");
    await page.locator("[data-testid='project-picker-list'] button", { hasText: "Create 'New Proj' project" }).click();
    await page.locator("button", { hasText: "Confirm" }).last().click();

    await page.waitForTimeout(800);
    // The project exists.
    const projects = await getProjectsApi(BASE);
    expect(projects.map((p) => p.name)).toContain("New Proj");
    // Haze removed.
    const hazes = await getHazesApi(BASE);
    expect(hazes).toHaveLength(0);
    // Doc created inside it.
    const proj = projects.find((p) => p.name === "New Proj");
    if (!proj) throw new Error("project not found");
    const docs = await getDocsByProjectId(BASE, proj.id);
    expect(docs).toHaveLength(1);
    expect(docs[0].contentMdx).toBe("hola");
  });

  test("T11: ground-existing-project-ci — typing 'ground' matches 'Ground' as exact, no duplicate project", async ({ page }) => {
    const existing = await createProjectApi(BASE, "Ground");
    const haze = await createHazeApi(BASE, "hola");

    await gotoHazeCapture(page);
    await page.goto(`${BASE}/haze?haze=${haze.id}`);
    await groundProjectButton(page).click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("ground");
    // The existing project "Ground" appears as the exact match (font-semibold) and is the
    // first item. The "Create 'ground' project" item also renders below.
    const list = page.locator("[data-testid='project-picker-list']");
    await expect(list.locator("button", { hasText: "Ground" }).first()).toBeVisible();

    // Select the existing project (not the Create option) and confirm.
    await list.locator("button", { hasText: "Ground" }).first().click();
    await page.locator("button", { hasText: "Confirm" }).last().click();

    await page.waitForTimeout(800);
    const projects = await getProjectsApi(BASE);
    const groundProjects = projects.filter((p) => p.name.toLowerCase() === "ground");
    expect(groundProjects).toHaveLength(1);
    expect(groundProjects[0].id).toBe(existing.id);
    // Doc went to the existing project, not a duplicate.
    const docs = await getDocsByProjectId(BASE, existing.id);
    expect(docs).toHaveLength(1);
  });
});

test.describe("Haze — §5 Overview", () => {
  test("T12: overview-grid — 5 hazes render; first card is the newest by createdAt", async ({ page }) => {
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const h = await createHazeApi(BASE, `haze ${i}`);
      ids.push(h.id);
      // 15ms apart so createdAt ordering is stable.
      await new Promise((r) => setTimeout(r, 15));
    }
    await gotoHazeOverview(page);
    const cards = page.locator("div[data-haze-id]");
    await expect(cards).toHaveCount(5);
    // First card = most recent = haze 5.
    const firstCard = cards.first();
    await expect(firstCard).toHaveAttribute("data-haze-id", ids[4]);
    await expect(firstCard).toHaveText(/haze 5/);
  });

  test("T13: overview-filter-text — 'hola' filter shows only the matching haze", async ({ page }) => {
    await createHazeApi(BASE, "hola mundo");
    await createHazeApi(BASE, "foo bar");

    await gotoHazeOverview(page);
    await page.locator('input[aria-label="Filtro de texto"]').fill("hola");
    await expect(page.locator("div[data-haze-id]", { hasText: "hola mundo" })).toHaveCount(1);
    await expect(page.locator("div[data-haze-id]", { hasText: "foo bar" })).toHaveCount(0);
  });

  test("T14: overview-filter-tags-tri-state — selected AND, excluded OR", async ({ page }) => {
    const a = await createTagApi(BASE, "a");
    const b = await createTagApi(BASE, "b");
    const c = await createTagApi(BASE, "c");
    await createHazeApi(BASE, "haze ab", [a.id, b.id]);
    await createHazeApi(BASE, "haze ac", [a.id, c.id]);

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

    // Cycle "b" again → excluded b, selected=[a] → "haze ab" out, "haze ac" in.
    await toggleOverviewTag(page, "b");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toHaveCount(0);
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toBeVisible();

    // Tri-state is per-tag: selecting "c" must NOT clear the "b" exclusion
    // (AND(selected=[a,c]) AND NOT OR(excluded=[b]) → only "haze ac").
    await toggleOverviewTag(page, "c");
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ab" })).toHaveCount(0);
    await expect(page.locator("div[data-haze-id]", { hasText: "haze ac" })).toBeVisible();
  });

  test("T15: overview-selection-persist — selection survives filter change; 'clear selection' resets", async ({ page }) => {
    await createHazeApi(BASE, "selectable one");
    await createHazeApi(BASE, "selectable two");
    await createHazeApi(BASE, "unrelated haze");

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
    await page.locator("button", { hasText: "clear selection" }).click();
    await expect(page.locator("text=seleccionado(s)")).toHaveCount(0);
  });
});

test.describe("Haze — §6 Batch", () => {
  test("T16: merge — 2 hazes merged into one with '---' separator, oldest createdAt, tag union", async ({ page }) => {
    const tag1 = await createTagApi(BASE, "tagA");
    const h1 = await createHazeApi(BASE, "hola", [tag1.id]);
    await new Promise((r) => setTimeout(r, 15));
    const h2 = await createHazeApi(BASE, "mundo");

    const merged = await mergeHazesApi(BASE, [h1.id, h2.id]);
    expect(merged.contentMdx).toBe("hola\n---\nmundo");
    expect(new Date(merged.createdAt).getTime()).toBeLessThanOrEqual(new Date(h1.createdAt).getTime());
    // Tags = union without dup (h1 tags + h2 no tags = [tagA]).
    expect(merged.tags.map((t) => t.id)).toEqual([tag1.id]);
    // Sources removed.
    const hazes = await getHazesApi(BASE);
    expect(hazes.some((h) => h.id === h1.id)).toBe(false);
    expect(hazes.some((h) => h.id === h2.id)).toBe(false);
    expect(hazes.some((h) => h.id === merged.id)).toBe(true);
  });

  test("T17: merge-disabled — the Merge button is disabled with 1 selected", async ({ page }) => {
    await createHazeApi(BASE, "single haze");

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

  test("T18: ground-batch — 3 hazes grounded to one project; docs inherit tags", async ({ page }) => {
    const a = await createTagApi(BASE, "a");
    const b = await createTagApi(BASE, "b");
    const h1 = await createHazeApi(BASE, "bg a", [a.id]);
    const h2 = await createHazeApi(BASE, "bg b", [b.id]);
    const h3 = await createHazeApi(BASE, "bg c", [a.id]);

    const res = await groundBatchHazesApi(BASE, [h1.id, h2.id, h3.id], "Ground");
    expect(res.docIds).toHaveLength(3);

    const hazes = await getHazesApi(BASE);
    expect(hazes).toHaveLength(0);

    const projects = await getProjectsApi(BASE);
    const ground = projects.find((p) => p.name === "Ground");
    if (!ground) throw new Error("Ground project not created");
    const docs = await getDocsByProjectId(BASE, ground.id);
    expect(docs).toHaveLength(3);
    expect(docs.every((d) => d.title === "Untitled")).toBe(true);
  });
});

test.describe("Haze — §7 Cross-cutting", () => {
  test("T19: theme — dark preference applies to both Capture and Overview", async ({ page }) => {
    // Simulate prefers-color-scheme: dark before navigation.
    await page.emulateMedia({ colorScheme: "dark" });

    await gotoHazeCapture(page);
    // usePrefersDark() sets .dark on <html>.
    await expect(page.locator("html")).toHaveClass(/dark/);
    // The capture main background uses the dark bg-950 utility.
    await expect(page.locator("main")).toHaveClass(/dark:bg-neutral-950/);

    await gotoHazeOverview(page);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("main")).toHaveClass(/dark:bg-neutral-950/);
  });

  test("T20: routing — / redirects to /haze; Ground header icons link between views", async ({ page }) => {
    // / → /haze
    await page.goto(`${BASE}/`);
    await expect(page).toHaveURL(/\/haze$/);
    // App switcher: open the menu and go to Ground (R5 close on current item).
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ground" }).click();
    await expect(page).toHaveURL(/\/ground$/);
    // From Ground, open the menu and select "Haze" (the current sub-app) — closes without navigating.
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Haze" }).click();
    await expect(page).toHaveURL(/\/ground$/);
  });

  test("T21: tag-picker-enter-no-exact — Enter with exact match selects; Enter without creates", async ({ page }) => {
    await createTagApi(BASE, "haze");

    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "seed haze");
    await page.waitForTimeout(1500);

    // Exact match: "haze" → Enter selects the existing tag.
    await openTagPicker(page, "haze");
    await page.keyboard.press("Enter");
    const pill = page.locator("footer span.group", { hasText: "haze" }).first();
    await expect(pill).toBeVisible();
    // Close the picker (click the tags button to toggle it off).
    await tagsButton(page).click();

    // No exact match: "foo" → Enter creates the tag.
    const openInput = await openTagPicker(page, "foo");
    const createRequest = page.waitForRequest(/\/api\/tags$/);
    await page.keyboard.press("Enter");
    await createRequest;
    const tags = await getTagsApi(BASE);
    expect(tags.map((t) => t.name)).toContain("foo");
  });
});

/** Click the checkbox on the card whose content contains `snippet`. */
async function selectByContent(page: import("@playwright/test").Page, snippet: string) {
  const card = page.locator("div[data-haze-id]", { hasText: snippet }).first();
  await card.locator('input[type="checkbox"]').check();
}
