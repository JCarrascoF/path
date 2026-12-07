/**
 * UI helpers for the sidebar and doc tree. Locators use accessible titles /
 * aria-labels and text, so they are stable across re-renders.
 *
 * Sidebar layout:
 *   <aside>
 *     <header>  Ground  [+ Proyecto]
 *     <nav>
 *       <div class="mb-2 px-2">
 *         {projects.map: <div class="group flex ...">   <- project row
 *             <button class="...truncate...">{p.name}</button>
 *             <button aria-label="Borrar proyecto {p.name}">×</button>
 *         </div>
 *         {activeProjectId && <button>+ Nuevo documento</button>}   <- root doc
 *       </div>
 *       <DocTree>  (each doc row is <div class="group ...">, title on the name button)
 */
import { expect, Locator, Page } from "@playwright/test";

export const APP = "/ground";

export async function gotoApp(page: Page): Promise<void> {
  await page.goto(APP);
  await page.evaluate(async () => {
    try {
      // Drop any in-flight/stale React Query state from the previous test.
      const rq = (window as any).__RQ;
      if (rq?.invalidate) await rq.invalidate();
    } catch {
      /* ignore */
    }
  });
  await newProjectButton(page).waitFor({ state: "visible" });
}

/** Clicks the "Proyecto" button in the sidebar header. */
export function newProjectButton(page: Page): Locator {
  return page.getByRole("button", { name: "Proyecto", exact: true });
}

/**
 * Creates a project through the UI using the app's new-project dialog.
 */
export async function createProjectUi(page: Page, name: string): Promise<void> {
  await newProjectButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
  await dialog.getByLabel("Nombre del proyecto").fill(name);
  await dialog.getByRole("button", { name: "Crear" }).click();
  await expect(dialog).toHaveCount(0);
  await projectRow(page, name).waitFor({ state: "visible" });
}

/**
 * A project row. Project name buttons use `font-medium` (doc name buttons
 * don't), so `aside button.font-medium` selects only project rows. The row
 * is the ancestor `div.group` that contains the matching button.
 */
export function projectRow(page: Page, name: string): Locator {
  return page
    .locator("aside nav button.font-medium")
    .filter({ hasText: name })
    .first()
    .locator("xpath=ancestor::div[contains(@class,'group')]");
}

/** Selects a project by clicking its name (and ensures it is expanded). */
export async function selectProject(page: Page, name: string): Promise<void> {
  const row = projectRow(page, name);
  const button = row.getByRole("button", { name, exact: true });
  if ((await button.getAttribute("aria-current")) === "true") {
    const toggle = row.locator("[data-testid^='project-toggle-']");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
    return;
  }
  // Justo después de un drop, dnd-kit se traga el primer clic: se reintenta
  // hasta que el botón se marca como proyecto activo (`aria-current`).
  for (let attempt = 0; attempt < 3; attempt++) {
    await button.click();
    try {
      await button
        .and(page.locator("[aria-current='true']"))
        .waitFor({ state: "visible", timeout: 1000 });
      return;
    } catch {
      // Retry if dnd-kit swallowed the click
    }
  }
}

/** Renames a project via double-click inline edit in the sidebar. */
export async function renameProjectUi(
  page: Page,
  oldName: string,
  newName: string
): Promise<void> {
  const row = projectRow(page, oldName);
  await row.getByRole("button", { name: oldName, exact: true }).dblclick();
  const input = page.locator("aside .group input");
  await input.fill(newName);
  await input.press("Enter");
  await expectRowVisible(page, newName);
}

export async function expectRowVisible(page: Page, name: string): Promise<void> {
  await projectRow(page, name).waitFor({ state: "visible" });
}

/** The "Nuevo documento" button rendered under the active project. */
export function newDocButton(page: Page): Locator {
  // Scope to the active project (its name button carries aria-current) so the
  // locator stays stable when several projects are expanded.
  return page
    .locator("aside nav button[aria-current='true']")
    .locator("xpath=ancestor::div[contains(@class,'group')]/..")
    .locator("[data-testid^='project-new-doc-root-']");
}

/**
 * The MDXEditor WYSIWYG pane. MDXEditor exposes it as a textbox labelled
 * "editable markdown" (the [role=contenteditable] attribute is on the inner
 * element, not visible via the locator without an additional descendant).
 */
export function editorPane(page: Page): Locator {
  return page.getByRole("textbox", { name: "editable markdown" }).first();
}

/**
 * Creates a root doc in the active project via the UI. Docs are auto-titled
 * "Nuevo documento", so callers that create several must rename each one
 * before creating the next.
 */
export async function createDocUi(page: Page): Promise<void> {
  await newDocButton(page).click();
  await editorPane(page).waitFor({ state: "visible" });
}

/** A doc row by exact name (scoped to the sidebar, excludes toolbar buttons). */
export function docRow(page: Page, title: string): Locator {
  return docNameButton(page, title).locator(
    "xpath=ancestor::div[contains(@class,'group')]"
  );
}

/** The clickable name button inside a doc row (titled with the doc name). */
export function docNameButton(page: Page, title: string): Locator {
  return page.locator(`aside .group button[title='${title}']`);
}

/** A doc row's inline action button (title attribute = tooltip). */
export function docActionButton(page: Page, docTitle: string, action: string) {
  return docNameButton(page, docTitle)
    .locator("..")
    .locator(`button[title='${action}']`);
}

/** Creates a child doc under `docTitle` via the UI. */
export async function createChildUi(page: Page, docTitle: string): Promise<void> {
  await docActionButton(page, docTitle, "Crear sub-doc").click();
  await docNameButton(page, "Nuevo documento").waitFor({ state: "visible" });
}

/** Renames a doc via double-click inline edit. */
export async function renameDocUi(
  page: Page,
  oldTitle: string,
  newTitle: string
): Promise<void> {
  await docNameButton(page, oldTitle).dblclick();
  const input = page.locator("aside .group input");
  await input.fill(newTitle);
  await input.press("Enter");
  await docNameButton(page, newTitle).waitFor({ state: "visible" });
}

/** Opens the delete dialog for a doc. */
export async function openDocDeleteDialog(page: Page, docTitle: string) {
  await docActionButton(page, docTitle, "Eliminar").click();
}

export function confirmDialog(page: Page) {
  return page.locator("[role=dialog]").first();
}

export async function confirmDialogConfirm(page: Page, label = "Borrar") {
  const dialog = confirmDialog(page);
  await dialog.getByRole("button", { name: label }).click();
  await expect(dialog).toHaveCount(0);
}

export async function confirmDialogCancel(page: Page, label = "Cancelar") {
  const dialog = confirmDialog(page);
  await dialog.getByRole("button", { name: label }).click();
  await expect(dialog).toHaveCount(0);
}

/** The placeholder text in the main area. */
export function mainPlaceholder(page: Page, text: string) {
  return page.locator("main").getByText(text);
}

/** The breadcrumb in the header. */
export function header(page: Page) {
  return page.locator("header nav").first();
}

/** Waits until the breadcrumb shows the given text (project[/doc]). */
export async function expectHeaderContains(page: Page, text: string) {
  await header(page).getByText(text, { exact: false }).waitFor();
}

/**
 * Types into the MDXEditor WYSIWYG pane.
 */
export async function typeInEditor(page: Page, text: string): Promise<void> {
  const cm = editorPane(page);
  await cm.waitFor({ state: "visible" });
  await cm.click();
  await page.keyboard.type(text);
}

/** The save indicator in the header. */
export function saveIndicator(page: Page, text: string) {
  return page.locator("header").getByText(text);
}
