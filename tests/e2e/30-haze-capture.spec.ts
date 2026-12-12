/**
 * Haze — Capture (editor, tags, grounding, fullscreen) + overlay de captura.
 * Spec: docs/haze/spec/capture.md — T1–T20, 1:1.
 */
import { test, expect } from "../helpers/db-fixture";
import { getBaseUrl } from "../helpers/api";
import {
  gotoHazeCapture,
  gotoHazeOverview,
  typeInHazeEditor,
  createHazeApi,
  createTagApi,
  createProjectApi,
  getHazesApi,
  getDocsByProjectId,
  getTagsApi,
  getProjectsApi,
  tagsButton,
  openTagPicker,
  groundProjectButton,
} from "../helpers/haze";

const OVERLAY = '[data-testid="haze-capture-overlay"]';
const LAYOUT_ROOT = '[data-testid="haze-layout-root"]';
const PLUS_BUTTON = 'button[aria-label="Nuevo haze"]';

test.describe("Haze — Capture", () => {

  test("T1: capture-landing — editor is focused on /haze/capture, no prior hazes loaded", async ({ page }) => {
    await gotoHazeCapture(page);
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();
    // No haze card is loaded (haze is null until first character).
    await expect(page.locator("div[data-haze-id]")).toHaveCount(0);
  });

  test("T2: capture-autosave — typing + Enter inserts newline and creates the haze after debounce", async ({ page }) => {
    await gotoHazeCapture(page);
    const createRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/hazes") && r.request().method() === "POST" && r.ok()
    );
    await typeInHazeEditor(page, "hola");
    await page.keyboard.press("Enter");
    await typeInHazeEditor(page, "mundo");
    // Enter inserts a newline and stays in Capture; debounce (1s) persists.
    await expect(page).toHaveURL(/\/haze\/capture$/);
    await createRes;
    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes).toHaveLength(1);
    expect(hazes[0].contentMdx).toContain("hola");
    expect(hazes[0].contentMdx).toContain("mundo");
    expect(hazes[0].contentMdx).toContain("\n");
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
    await createTagApi(getBaseUrl(), "haze");
    await createTagApi(getBaseUrl(), "ground");
    await createTagApi(getBaseUrl(), "summit");

    await gotoHazeCapture(page);
    const seedRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/hazes") && r.request().method() === "POST" && r.ok()
    );
    await typeInHazeEditor(page, "seed haze");
    await seedRes;

    const input = await openTagPicker(page, "ha");
    await expect(input).toBeVisible();
    // Exact match "haze" appears in the list.
    await expect(page.locator("ul button", { hasText: "haze" })).toBeVisible();
    // "ground" and "summit" do not pass the 0.45 threshold for "ha".
    await expect(page.locator("ul button", { hasText: "ground" })).toHaveCount(0);
    await expect(page.locator("ul button", { hasText: "summit" })).toHaveCount(0);
    // The "haze" item is preselected (highlighted at index 0).
    await expect(page.locator("ul button", { hasText: "haze" }).first()).toHaveClass(/bg-surface-hover/);
  });

  test("T5: tag-picker-create — no results → Create 'foo' tag preselected → tag created", async ({ page }) => {
    await createTagApi(getBaseUrl(), "haze");

    await gotoHazeCapture(page);
    const seedRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/hazes") && r.request().method() === "POST" && r.ok()
    );
    await typeInHazeEditor(page, "seed haze");
    await seedRes;

    await openTagPicker(page, "foo");
    const createItem = page.locator("ul button", { hasText: "Crear tag 'foo'" });
    await expect(createItem).toBeVisible();
    // Preselected (only item in the list → highlight index 0).
    await expect(createItem).toHaveClass(/bg-surface-hover/);

    const tagResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && response.url().endsWith("/api/tags")
    );
    await createItem.click();
    await tagResponse;
    const tags = await getTagsApi(getBaseUrl());
    expect(tags.map((t) => t.name)).toContain("foo");
  });

  test("T6: tag-picker-pills — pill appears after click outside; delete removes only the link", async ({ page }) => {
    await createTagApi(getBaseUrl(), "haze");

    await gotoHazeCapture(page);
    const seedRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/hazes") && r.request().method() === "POST" && r.ok()
    );
    await typeInHazeEditor(page, "seed haze");
    await seedRes;

    await openTagPicker(page, "haze");
    await page.locator("ul button", { hasText: "haze" }).first().click();
    // Close the dropdown by clicking the tags button (outside the dropdown).
    await tagsButton(page).click();

    // Pill "haze" appears next to the button.
    const pill = page.locator("footer span.group", { hasText: "haze" }).first();
    await expect(pill).toBeVisible();

    // Hover shows the delete button; clicking it removes the pill.
    await pill.hover();
    await pill.getByRole("button", { name: "Quitar tag haze" }).click();
    await expect(page.locator("footer span.group", { hasText: "haze" })).toHaveCount(0);

    // The tag itself still exists in the DB (R10).
    const tags = await getTagsApi(getBaseUrl());
    expect(tags.map((t) => t.name)).toContain("haze");
    // Sanity: the haze is untouched by the pill deletion.
    const hazes = await getHazesApi(getBaseUrl());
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

  test("T9: ground-existing — UI flow → doc in existing project, haze removed, returns to Overview", async ({ page }) => {
    const tag = await createTagApi(getBaseUrl(), "haze");
    const project = await createProjectApi(getBaseUrl(), "Ground");
    const haze = await createHazeApi(getBaseUrl(), "hola", [tag.id]);

    await gotoHazeCapture(page);
    // Open the haze from its id (same path as Overview card click, R29).
    await page.goto(`/haze/capture?haze=${haze.id}`);
    await expect(page.locator(".mdxeditor [contenteditable]")).toContainText("hola");

    await groundProjectButton(page).click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("Ground");
    await page.locator("[data-testid='project-picker-list'] button", { hasText: "Ground" }).first().click();
    const groundRes = page.waitForResponse(
      (r) => r.url().includes("/ground") && r.request().method() === "POST" && r.ok()
    );
    await page.locator("button", { hasText: "Confirmar" }).last().click();
    await groundRes;
    // Haze removed from the DB.
    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes).toHaveLength(0);
    // Doc created in the project with title derived from first line, tag inherited.
    const docs = await getDocsByProjectId(getBaseUrl(), project.id);
    expect(docs).toHaveLength(1);
    expect(docs[0].title).toBe("hola");
    expect(docs[0].contentMdx).toBe("");
    expect(docs[0].parentId).toBeNull();
    // Returned to Overview (/haze) after grounding.
    await page.waitForURL("**/haze");
  });

  test("T10: ground-create-project — UI flow → 'Create New Proj project' creates the project and grounds on Enter", async ({ page }) => {
    const haze = await createHazeApi(getBaseUrl(), "hola");

    await gotoHazeCapture(page);
    await page.goto(`/haze/capture?haze=${haze.id}`);
    await groundProjectButton(page).click();
    const input = page.locator('input[aria-label="Buscar proyecto"]');
    await input.waitFor({ state: "visible", timeout: 5000 });
    await input.fill("New Proj");
    const groundRes = page.waitForResponse(
      (r) => r.url().includes("/ground") && r.request().method() === "POST" && r.ok()
    );
    await input.press("Enter");
    await groundRes;
    await page.waitForURL("**/haze");
    // The project exists.
    const projects = await getProjectsApi(getBaseUrl());
    expect(projects.map((p) => p.name)).toContain("New Proj");
    // Haze removed.
    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes).toHaveLength(0);
    // Doc created inside it.
    const proj = projects.find((p) => p.name === "New Proj");
    if (!proj) throw new Error("project not found");
    const docs = await getDocsByProjectId(getBaseUrl(), proj.id);
    expect(docs).toHaveLength(1);
    expect(docs[0].title).toBe("hola");
    expect(docs[0].contentMdx).toBe("");
  });

  test("T11: ground-existing-project-ci — typing 'ground' matches 'Ground' as exact, no duplicate project", async ({ page }) => {
    const existing = await createProjectApi(getBaseUrl(), "Ground");
    const haze = await createHazeApi(getBaseUrl(), "hola");

    await gotoHazeCapture(page);
    await page.goto(`/haze/capture?haze=${haze.id}`);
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
    const groundRes = page.waitForResponse(
      (r) => r.url().includes("/ground") && r.request().method() === "POST" && r.ok()
    );
    await page.locator("button", { hasText: "Confirmar" }).last().click();
    await groundRes;
    const projects = await getProjectsApi(getBaseUrl());
    const groundProjects = projects.filter((p) => p.name.toLowerCase() === "ground");
    expect(groundProjects).toHaveLength(1);
    expect(groundProjects[0].id).toBe(existing.id);
    // Doc went to the existing project, not a duplicate.
    const docs = await getDocsByProjectId(getBaseUrl(), existing.id);
    expect(docs).toHaveLength(1);
  });
});

test.describe("Haze — §5 Overview", () => {

  test("T12: theme — dark preference applies to both Capture and Overview", async ({ page }) => {
    // Simulate prefers-color-scheme: dark before navigation.
    await page.emulateMedia({ colorScheme: "dark" });

    await gotoHazeCapture(page);
    // usePrefersDark() sets .dark on <html>.
    await expect(page.locator("html")).toHaveClass(/dark/);
    // El fondo del canvas vive en el layout persistente de Haze.
    await expect(page.locator(LAYOUT_ROOT)).toHaveClass(/bg-canvas/);

    await gotoHazeOverview(page);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(LAYOUT_ROOT)).toHaveClass(/bg-canvas/);
  });

  test("T13: routing — / renders Haze; Ground header icons link between views", async ({ page }) => {
    // / renders Haze directly
    await page.goto(`/`);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Haze");
    // App switcher: open the menu and go to Ground (R5 close on current item).
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ground" }).click();
    await expect(page).toHaveURL(/\/ground$/);
    // From Ground, open the menu and select "Haze" (the current sub-app) — closes without navigating.
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Haze" }).click();
    await expect(page).toHaveURL(/\/ground$/);
  });

  test("T14: capture-save-button — 'Save' button persists the editor content", async ({ page }) => {
    const haze = await createHazeApi(getBaseUrl(), "save test");

    await gotoHazeCapture(page);
    await page.goto(`/haze/capture?haze=${haze.id}`);
    await expect(page.locator(".mdxeditor [contenteditable]")).toContainText("save test");

    // Modify the content and click Save.
    await typeInHazeEditor(page, " edited");
    const saveRes = page.waitForResponse(
      (r) =>
        r.url().includes("/api/hazes/") &&
        (r.request().method() === "PUT" || r.request().method() === "PATCH") &&
        r.ok()
    );
    await page.locator("button", { hasText: "Guardar" }).click();
    await saveRes;
    await page.waitForURL("**/haze");

    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes[0].contentMdx).toBe("save test edited");
  });

  test("T15: capture-cmd-enter-saves-and-exits — Enter inserts newline; Cmd/Ctrl+Enter saves and navigates to Overview", async ({ page }) => {
    const haze = await createHazeApi(getBaseUrl(), "enter save");

    await gotoHazeCapture(page);
    await page.goto(`/haze/capture?haze=${haze.id}`);
    await expect(page.locator(".mdxeditor [contenteditable]")).toContainText("enter save");

    // Enter inserts a newline and stays in Capture.
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await typeInHazeEditor(page, "line 2");
    await expect(page).toHaveURL(new RegExp(`/haze/capture\\?haze=${haze.id}$`));

    // Cmd/Ctrl+Enter saves immediately and navigates to /haze.
    const modifier = process.platform === "darwin" ? "Meta" : "Control";
    const saveRes = page.waitForResponse(
      (r) =>
        r.url().includes("/api/hazes/") &&
        (r.request().method() === "PUT" || r.request().method() === "PATCH") &&
        r.ok()
    );
    await page.keyboard.press(`${modifier}+Enter`);
    await saveRes;
    await expect(page).toHaveURL(/\/haze$/);

    const hazes = await getHazesApi(getBaseUrl());
    expect(hazes[0].contentMdx).toContain("enter save");
    expect(hazes[0].contentMdx).toContain("line 2");
  });

  test("T16: capture-overlay-always-on — haze nuevo: overlay presente, pointer-events auto, + disabled", async ({ page }) => {
    await gotoHazeCapture(page);

    // (a) editor pre-focalizado (capture.md T1).
    const editor = page.locator(".mdxeditor [contenteditable]");
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();

    // (b) overlay visible, bg-black/45, pointer-events: auto (R30, I6).
    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/bg-black\/45/);
    await expect(overlay).toHaveClass(/pointer-events-auto/);
    await expect(overlay).toHaveAttribute("aria-hidden", "true");

    // (c) "+" visible pero disabled (R32, R33).
    const plus = page.locator(PLUS_BUTTON);
    await expect(plus).toBeVisible();
    await expect(plus).toBeDisabled();
    await expect(plus).toHaveAttribute("aria-disabled", "true");
  });

  // ── T16 ────────────────────────────────────────────────────────────

  test("T17: capture-overlay-on-existing-haze — haze existente: overlay SÍ presente, + SÍ disabled", async ({ page }) => {
    const haze = await createHazeApi(getBaseUrl(), "foo");
    await page.goto(`/haze/capture?haze=${haze.id}`);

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

  // ── T17 ────────────────────────────────────────────────────────────

  test("T18: overlay-blocks-overview — Overview inoperable, scroll preservado", async ({ page }) => {
    await createHazeApi(getBaseUrl(), "haze alpha one");
    await createHazeApi(getBaseUrl(), "haze beta two");

    // Pre-condición: scroll medible en Overview (o 0 en desktop sin scroll).
    await gotoHazeOverview(page);
    const scroller = page.locator("section").first();
    await expect(scroller).toBeVisible();
    const scrollTopBefore = await scroller.evaluate((el) => {
      el.scrollTop = 100;
      return el.scrollTop;
    });

    // Navegar a Capture vía "+".
    await page.locator(PLUS_BUTTON).click();
    await expect(page).toHaveURL(/\/haze\/capture$/);

    // (a) overlay cubre la app completa (header + canvas) (R30).
    const overlay = page.locator(OVERLAY);
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveClass(/bg-black\/45/);

    // (b) click sobre una HazeCard visible bajo el overlay → sale a /haze (R26)
    // sin seleccionar la card ni abrir ?haze=<id>; GET /api/hazes invariante.
    const selectionBefore = await page.evaluate(() => sessionStorage.getItem("haze.overview.selection"));
    const hazesBefore = JSON.stringify((await getHazesApi(getBaseUrl())).map((h) => ({ id: h.id, c: h.contentMdx })));

    const card = page.locator("[data-haze-id]", { hasText: "haze beta two" }).first();
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    expect(cardBox, "la HazeCard debe ser visible bajo el overlay").not.toBeNull();
    await page.mouse.click(cardBox!.x + 10, cardBox!.y + 10);
    await expect(page).toHaveURL(/\/haze$/);

    const hazesAfter = JSON.stringify((await getHazesApi(getBaseUrl())).map((h) => ({ id: h.id, c: h.contentMdx })));
    expect(hazesAfter).toBe(hazesBefore);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("haze.overview.selection"))).toBe(selectionBefore);

    // (c) volver a Capture y click en el FiltersBar bajo el overlay → sale a /haze (R26),
    // filtros invariantes en sessionStorage.
    await page.locator(PLUS_BUTTON).click();
    await expect(page).toHaveURL(/\/haze\/capture$/);
    const filtersBefore = await page.evaluate(() => sessionStorage.getItem("haze.overview.filters"));
    const last24h = page.getByRole("button", { name: "Últimas 24 h" });
    await expect(last24h).toBeVisible();
    const btnBox = await last24h.boundingBox();
    expect(btnBox, "el botón Últimas 24 h debe ser visible bajo el overlay").not.toBeNull();
    await page.mouse.click(btnBox!.x + btnBox!.width / 2, btnBox!.y + btnBox!.height / 2);
    await expect(page).toHaveURL(/\/haze$/);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("haze.overview.filters"))).toBe(filtersBefore);

    // (d) el chrome del header NO está bajo el overlay: R24/R30 (su uso desde
    // Capture lo cubren T7 y T13 de capture.md).

    // (e) volver a Capture y Esc → /haze (R26). Mover el focus fuera del editor
    // antes de presionar Esc (el editor lo maneja él solo).
    await page.locator(PLUS_BUTTON).click();
    await expect(page).toHaveURL(/\/haze\/capture$/);
    await page.locator("button[aria-label='Cambiar de sub-app']").focus();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/haze$/);

    // (f) scrollTop de Overview es el mismo (R27, overview.md R7).
    await expect(page.locator("section").first()).toHaveJSProperty("scrollTop", scrollTopBefore);
  });

  // ── T18 ────────────────────────────────────────────────────────────

  test("T19: plus-button-independent-of-app-switcher — estructura DOM", async ({ page }) => {
    await gotoHazeCapture(page);

    const appSwitcher = page.getByRole("button", { name: "Cambiar de sub-app" });
    await expect(appSwitcher).toHaveText("Haze");

    // El "+" no está dentro del contenedor del AppSwitcher (su `div.relative`).
    const plusInsideSwitcher = await appSwitcher.evaluate((sw) => {
      const wrapper = sw.parentElement;
      return !!wrapper?.querySelector('button[aria-label="Nuevo haze"]');
    });
    expect(plusInsideSwitcher).toBe(false);
    // El botón del AppSwitcher no contiene el "+".
    const appButtonHtml = await appSwitcher.innerHTML();
    expect(appButtonHtml).not.toContain("Nuevo haze");
  });

  // ── T19 ────────────────────────────────────────────────────────────

  test("T20: overlay-with-dark-theme — dark mode aplicado", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await gotoHazeCapture(page);

    // Estilos dark aplicados (R29, T12).
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(LAYOUT_ROOT)).toHaveClass(/bg-canvas/);

    // Overlay y card de haze visibles en dark mode.
    await expect(page.locator(OVERLAY)).toBeVisible();
    await expect(page.locator(".mdxeditor [contenteditable]")).toBeVisible();
  });

  test("T21: capture-esc-flushes-and-overview-link", async ({ page }) => {
    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "Haze con flush en Esc");
    await expect(page.getByRole("button", { name: "Guardar" })).toBeEnabled();
    const flushRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/hazes") && r.request().method() === "POST" && r.ok()
    );
    await page.keyboard.press("Escape");
    await flushRes;

    await expect(page).toHaveURL(/\/haze$/);
    await expect(page.getByText("Haze con flush en Esc")).toBeVisible();

    await gotoHazeCapture(page);
    const overviewBtn = page.getByRole("button", { name: /Overview \(\d+\)/ });
    await expect(overviewBtn).toBeVisible();
    await overviewBtn.click();
    await expect(page).toHaveURL(/\/haze$/);
  });

  test("T22: tag-picker-color-create-and-update", async ({ page }) => {
    await gotoHazeCapture(page);
    await typeInHazeEditor(page, "Haze con tag coloreado");

    const card = page.getByTestId("haze-capture-card");
    const tagsBtn = card.getByRole("button", { name: "tags" });
    await expect(tagsBtn).toBeEnabled();

    // Abrir TagPicker, escribir nuevo tag, elegir color #12ab34 y crear
    await tagsBtn.click();
    const input = card.locator('input[placeholder*="tag" i]');
    await input.fill("colornew");
    await card.locator('[data-testid="tag-create-color-custom"]').fill("#12ab34");
    await card.getByText(/colornew/i).first().click();

    const pill = card.locator('[data-tag-color="#12ab34"]', { hasText: "colornew" });
    await expect(pill).toBeVisible();

    // Reabrir picker y cambiar color a #e11d48
    await tagsBtn.click();
    await card.locator('[data-testid="tag-color-btn-colornew"]').click();
    await card.locator('[data-testid="tag-edit-color-colornew-custom"]').fill("#e11d48");

    await expect(card.locator('[data-tag-color="#e11d48"]', { hasText: "colornew" })).toBeVisible();
  });
});
