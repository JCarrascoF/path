/**
 * mdx-editor.md — Tests E2E (T1–T8).
 *
 * Reemplaza a 15-editor-preview.spec.ts y 18-ghost-preview.spec.ts (specs
 * anuladas por el switch a @mdxeditor/editor).
 */
import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  typeInEditor,
  editorPane,
  saveIndicator,
  docNameButton,
  renameDocUi,
} from "../helpers/project";

/** T6: botón de toggle modo (WYSIWYG ↔ Split). */
function modeToggle(page: import("@playwright/test").Page) {
  return page.locator("header button[aria-label='Cambiar modo de editor']");
}

/** Pane raw (solo visible en Split). */
function rawPane(page: import("@playwright/test").Page) {
  return page.locator("textarea[aria-label='MDX source']");
}

test.describe("MDXEditor (mdx-editor.md)", () => {
  test("T1: WYSIWYG renderiza MD (R1)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Escribir heading
    await typeInEditor(page, "# Hola");
    // Lexical Shortcut convierte `# ` en <h1>
    await expect(editorPane(page).locator("h1")).toBeVisible();
    await expect(editorPane(page).locator("h1")).toContainText("Hola");

    // Escribir blockquote
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("> cita");
    await expect(editorPane(page).locator("blockquote")).toBeVisible();
    await expect(editorPane(page).locator("blockquote")).toContainText("cita");
  });

  test("T2: contenido MDX con Task se renderiza (R4)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Usar Split mode para escribir Task (R4)
    await modeToggle(page).click();
    await rawPane(page).waitFor({ state: "visible" });
    await rawPane(page).fill('<Task title="Mi tarea" />');
    // Esperar setMarkdown
    await page.waitForTimeout(300);

    // Volver a WYSIWYG
    await modeToggle(page).click();
    await page.waitForTimeout(500);

    // El componente Task se renderiza como un bloque (no como MDX crudo)
    // Verificar que no aparece el texto MDX crudo
    await expect(editorPane(page)).not.toContainText("<Task");
    // Verificar que hay un bloque de componente (data-lexical-decorator)
    await expect(editorPane(page).locator("[data-lexical-decorator]")).toBeVisible();
  });

  test("T3: theme se aplica (R5)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // El editor hereda el theme vía CSS variables (R5).
    // Verificar que las variables CSS del theme están definidas.
    const themeVars = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return {
        background: root.getPropertyValue("--background"),
        foreground: root.getPropertyValue("--foreground"),
      };
    });
    expect(themeVars.background).toBeTruthy();
    expect(themeVars.foreground).toBeTruthy();
  });

  test("T4: Task se inserta desde Split (R3/R4)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Switch a Split
    await modeToggle(page).click();
    await rawPane(page).waitFor({ state: "visible" });

    // Escribir Task en el pane raw
    await rawPane(page).fill('<Task title="Mi tarea" />');
    await page.waitForTimeout(500);

    // Guardar (Ctrl+Enter)
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "Guardado")).toBeVisible();
  });

  test("T5: flush on doc switch (R13)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Doc A");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Doc B");

    // Escribir en Doc A
    await typeInEditor(page, "contenido A");
    await page.waitForTimeout(100); // No esperar autosave

    // Switch a Doc B (flush)
    await docNameButton(page, "Doc B").click();
    await page.waitForTimeout(200);

    // Verificar que Doc A se guardó
    await docNameButton(page, "Doc A").click();
    await expect(editorPane(page)).toContainText("contenido A");
  });

  test("T6: Split/WYSIWYG toggle (R2)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Inicial: WYSIWYG (no hay textarea raw visible)
    await expect(rawPane(page)).not.toBeVisible();

    // Toggle a Split
    await modeToggle(page).click();
    await expect(rawPane(page)).toBeVisible();

    // Toggle de vuelta a WYSIWYG
    await modeToggle(page).click();
    await expect(rawPane(page)).not.toBeVisible();

    // Verificar localStorage
    const mode = await page.evaluate(() => localStorage.getItem("ground.editorMode"));
    expect(mode).toBe("wysiwyg");
  });

  test("T7: Ctrl+Enter guarda (R11)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Escribir
    await typeInEditor(page, "texto guardado");
    await page.waitForTimeout(100); // No esperar autosave

    // Ctrl+Enter (guardar inmediato)
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "Guardado")).toBeVisible();
  });

  test.fixme("T8: Ctrl+K busca (R12)", async ({ page }) => {
    // searchPlugin no tiene UI visible por defecto; solo toggle de estado
    // (searchOpen$). La UI de búsqueda no está implementada en el MVP.
  });
});
