/**
 * docs/ground/spec/mdx-editor.md — T1–T12 (R1–R15, X1–X10).
 *
 * Superficie de edición WYSIWYG (MDXEditor) + Split toggleable + componente
 * embebido `<Task>`. El estado de guardado (autosave, Ctrl+Enter, Ctrl+K,
 * flush) está en 12-editor-persistence.spec.ts; el tema en 14-theme.spec.ts.
 */
import { test, expect } from "../helpers/db-fixture";
import { createProject, createDoc, getBaseUrl } from "../helpers/api";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  typeInEditor,
  editorPane,
  saveIndicator,
} from "../helpers/project";

/** Botón de toggle modo (WYSIWYG ↔ Split). */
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

  test("T2: theme se aplica (R4)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // El editor hereda el theme vía CSS variables (R4).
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

  test("T3: headings render with heading typography (R1)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const pane = editorPane(page);
    await pane.click();
    await page.keyboard.type("# Título");
    const h1 = pane.locator("h1").first();
    await expect(h1).toBeVisible();
    await expect(h1).toContainText("Título");

    const styles = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { fontSize: cs.fontSize, fontWeight: cs.fontWeight };
    });
    // .md-preview h1 { font-size: 1.6em; font-weight: 600 }
    expect(styles.fontSize).toBe("25.6px");
    expect(styles.fontWeight).toBe("600");
  });

  test("T4: empty toolbar is visually hidden (R1)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const toolbar = page.locator(".mdxeditor-toolbar").first();
    await expect(toolbar).toBeAttached();
    const box = await toolbar.boundingBox();
    expect(box).not.toBeNull();
    const styles = await toolbar.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { padding: cs.padding, overflow: cs.overflow };
    });
    // Contenido vacío + padding 0 + overflow hidden: nada visible.
    expect(styles.padding).toBe("0px");
    expect(styles.overflow).toBe("hidden");
  });

  test("T5: Split/WYSIWYG toggle (R2)", async ({ page }) => {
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

  test("T6: el render no inyecta <script> desde el contenido (R5)", async ({ page }) => {
    const project = await createProject(getBaseUrl(), "P1");
    const doc = await createDoc(getBaseUrl(), project.id, "XSS");
    const badRes = await page.request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: 'Texto seguro\n\n<script>window.__xssInjected = true</script>\n' },
    });
    expect(badRes.status()).toBe(400);

    await page.request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: "Texto seguro\n\n[xss](javascript:window.__xssInjected=true)\n" },
    });

    await page.goto(`/ground?doc=${doc.id}`);
    await expect(editorPane(page)).toBeVisible();
    await expect(editorPane(page)).toContainText("Texto seguro");
    expect(
      await page.evaluate(
        () => (window as unknown as { __xssInjected?: boolean }).__xssInjected
      )
    ).toBeUndefined();
  });

  test("T7: contenido MDX con Task se renderiza (R6)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Usar Split mode para escribir Task
    await modeToggle(page).click();
    await rawPane(page).waitFor({ state: "visible" });
    await rawPane(page).fill('<Task title="Mi tarea" />');
    await expect(rawPane(page)).toHaveValue('<Task title="Mi tarea" />');

    // Volver a WYSIWYG
    await modeToggle(page).click();

    // El componente Task se renderiza como un bloque (no como MDX crudo)
    await expect(editorPane(page)).not.toContainText("<Task");
    await expect(editorPane(page).locator("[data-lexical-decorator]")).toBeVisible();
  });

  test("T8: Task se inserta desde Split (R6)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Switch a Split
    await modeToggle(page).click();
    await rawPane(page).waitFor({ state: "visible" });

    // Escribir Task en el pane raw
    await rawPane(page).fill('<Task cardId="test-card-1" />');
    await expect(rawPane(page)).toHaveValue('<Task cardId="test-card-1" />');

    // Guardar (Ctrl+Enter)
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "Guardado")).toBeVisible();
  });

  test("T9: editor-reading-width-and-floating-menu", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "ReadingWidthProj");
    await createDocUi(page);

    const col = page.getByTestId("ground-doc-column");
    const widthBtn = page.getByTestId("ground-editor-width-toggle");
    await expect(col).toHaveClass(/max-w-4xl/);

    // Toggle to full width and verify persistence across reload
    await widthBtn.click();
    await expect(col).not.toHaveClass(/max-w-4xl/);
    await page.reload();
    await expect(page.getByTestId("ground-doc-column")).not.toHaveClass(/max-w-4xl/);

    // Toggle back to centered
    await page.getByTestId("ground-editor-width-toggle").click();
    await expect(page.getByTestId("ground-doc-column")).toHaveClass(/max-w-4xl/);

    // Split mode uses full width even when centered is selected
    await modeToggle(page).click();
    await expect(page.getByTestId("ground-doc-column")).not.toHaveClass(/max-w-4xl/);
    await modeToggle(page).click();
    await expect(page.getByTestId("ground-doc-column")).toHaveClass(/max-w-4xl/);

    const editor = page.locator(".mdxeditor [contenteditable]");
    await editor.click();
    await editor.fill("Texto para seleccionar");
    await editor.selectText();

    const toolbar = page.getByRole("toolbar", { name: "Formato y tareas" });
    await expect(toolbar).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Crear tarea" })).toBeVisible();
  });

  test("T10: editor-lists-checklists-gfm", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "ListsCodeProj");
    await createDocUi(page);

    const editor = page.locator(".mdxeditor [contenteditable]");
    await editor.click();
    await page.keyboard.type("- item lista");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("- [ ] tarea checklist");
    await page.keyboard.press("Control+Enter");
    await expect(editor.locator("ul")).toBeVisible();

    // R11: GFM tables and horizontal rules render and persist in contentMdx.
    const project = await createProject(getBaseUrl(), "GFMProj");
    const doc = await createDoc(getBaseUrl(), project.id, "GFM");
    const gfm = ["| col1 | col2 |", "| ---- | ---- |", "| a    | b    |", "", "---"].join("\n");
    await page.request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: gfm },
    });
    await page.goto(`/ground?doc=${doc.id}`);
    // Cell editors are nested [contenteditable] elements; the pane is the first.
    const gfmPane = editorPane(page);
    await expect(gfmPane).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("table")).toBeVisible();
    await expect(page.locator("hr")).toBeVisible();
  });

  test("T11: editor-emoji-command (R12, R15, X8)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "EmojiProj");
    await createDocUi(page);

    const editor = editorPane(page);
    await editor.click();
    await page.keyboard.type("Hola :roc");

    const emojiList = page.getByRole("listbox", { name: "Emojis" });
    await expect(emojiList).toBeVisible();
    await expect(emojiList).toContainText("🚀");

    await page.keyboard.press("Enter");
    await expect(emojiList).toBeHidden();
    await expect(editor).toContainText("Hola 🚀");

    // Auto-replace on closing colon
    await page.keyboard.type(" :fire:");
    await expect(editor).toContainText("Hola 🚀 🔥");

    // Persistence to contentMdx: save and reload
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "Guardado")).toBeVisible();
    await page.reload();
    const editorAfterReload = editorPane(page);
    await expect(editorAfterReload).toContainText("Hola 🚀 🔥");
    await editorAfterReload.click();

    // Click-to-confirm (R12)
    await page.keyboard.type(" :zap");
    await expect(emojiList).toBeVisible();
    await emojiList.getByRole("option", { name: /⚡/ }).click();
    await expect(emojiList).toBeHidden();
    await expect(editorAfterReload).toContainText("⚡");

    // No popover for times or URLs (R12)
    await page.keyboard.type(" 10:30 https://x.com");
    await expect(emojiList).toBeHidden();
    await expect(page.getByRole("listbox", { name: "Comandos" })).toBeHidden();

    // No popover inside a code block (R12)
    await page.keyboard.type(" /code");
    await page.keyboard.press("Enter");
    await expect(page.locator(".mdxeditor textarea")).toBeFocused();
    await page.keyboard.type(":roc");
    await expect(emojiList).toBeHidden();

    // X8: Split raw textarea does not show emoji popover
    await modeToggle(page).click();
    const raw = rawPane(page);
    await expect(raw).toBeVisible();
    await raw.click();
    await page.keyboard.type(" :roc");
    await expect(emojiList).toBeHidden();
  });

  test("T12: editor-slash-commands (R13, R14, R15, X8)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "SlashProj");
    await createDocUi(page);

    const editor = editorPane(page);
    await editor.click();
    const cmdList = page.getByRole("listbox", { name: "Comandos" });

    // /h2 -> Heading 2
    await page.keyboard.type("/h2");
    await expect(cmdList).toBeVisible();
    await expect(cmdList).toContainText("Título 2");
    await page.keyboard.press("Enter");
    await expect(cmdList).toBeHidden();
    await page.keyboard.type("Sección");
    await expect(editor.locator("h2")).toContainText("Sección");

    // Confirm paths (R13): h1, h3, num
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h1");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("TituloUno");
    await expect(editor.locator("h1")).toContainText("TituloUno");

    // Confirm /h3 with Tab (R15: confirms without inserting tab)
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h3");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(cmdList).toBeHidden();
    await page.keyboard.type("TituloTres");
    await expect(editor.locator("h3")).toContainText("TituloTres");

    await page.keyboard.press("Enter");
    await page.keyboard.type("/num");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("PasoUno");
    await expect(editor.locator("ol")).toContainText("PasoUno");

    // Confirm /todo (exits list with two Enters)
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/todo");
    await expect(cmdList).toBeVisible();
    await expect(cmdList).toContainText("Lista de tareas");
    await page.keyboard.press("Enter");
    await page.keyboard.type("PasoCheck");
    await expect(editor.locator("ul")).toContainText("PasoCheck");

    // Confirm /quote (exits list with two Enters)
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/quote");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Cita");
    await expect(editor.locator("blockquote")).toContainText("Cita");

    // Confirm /divider
    await page.keyboard.press("Enter");
    await page.keyboard.type("/divider");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(editor.locator("hr")).toBeVisible();

    // Click-to-confirm (R13)
    await page.keyboard.press("Enter");
    await page.keyboard.type("/divider");
    await expect(cmdList).toBeVisible();
    await cmdList.getByRole("option", { name: /Separador/ }).click();
    await expect(cmdList).toBeHidden();
    await expect(editor.locator("hr").nth(1)).toBeVisible();

    // Confirm /task inserts a card block (R13)
    await page.keyboard.press("Enter");
    await page.keyboard.type("/task");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-task-card]")).toBeVisible();

    // Click-to-confirm /task (R13)
    await page.keyboard.press("Enter");
    await page.keyboard.type("/task");
    await expect(cmdList).toBeVisible();
    await cmdList.getByRole("option", { name: /Insertar tarea/ }).click();
    await expect(cmdList).toBeHidden();
    await expect(page.locator("[data-task-card]").nth(1)).toBeVisible();

    // Escape closes popover without transforming
    await page.keyboard.press("Enter");
    await page.keyboard.type("/todo");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cmdList).toBeHidden();

    // R15: ArrowDown / ArrowUp move active selection in popover
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h");
    await expect(cmdList).toBeVisible();
    const options = cmdList.getByRole("option");
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowUp");
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(cmdList).toBeHidden();

    // Bilingual filter (ES + EN): /tarea and /lista
    await page.keyboard.press("Enter");
    await page.keyboard.type("/tarea");
    await expect(cmdList).toBeVisible();
    await expect(cmdList).toContainText("Lista de tareas");
    await page.keyboard.press("Escape");
    await expect(cmdList).toBeHidden();

    await page.keyboard.press("Enter");
    await page.keyboard.type("/lista");
    await expect(cmdList).toBeVisible();
    await expect(cmdList).toContainText("Lista con viñetas");
    await page.keyboard.press("Enter");
    await page.keyboard.type("primer item");
    await expect(editor.locator("ul", { hasText: "primer item" })).toContainText("primer item");

    // /subdocs inserts the <Subdocs /> block (R13)
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/subdocs");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(cmdList).toBeHidden();
    await expect(page.locator('[data-subdocs-empty="true"]')).toBeVisible();

    // /code confirms by creating a code block (R13)
    await page.keyboard.press("Enter");
    await page.keyboard.type("/code");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator(".mdxeditor textarea")).toBeVisible();

    // /table inserts a table (R13) — last, since focus lands asynchronously in a cell
    await editor.locator("h3").click();
    await page.keyboard.press("Enter");
    await page.keyboard.type("/table");
    await expect(cmdList).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(editor.locator("table")).toBeVisible();

    // X8: slash popover does not open in Split raw mode
    await modeToggle(page).click();
    const raw = rawPane(page);
    await expect(raw).toBeVisible();
    await raw.click();
    await page.keyboard.type("/h2");
    await expect(cmdList).toBeHidden();
  });

  test("T13: editor-click-anywhere-focus (R16)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "ClickFocusProj");
    await createDocUi(page);

    const mdxRoot = page.locator(".mdxeditor");
    await expect(mdxRoot).toBeVisible();
    const box = await mdxRoot.boundingBox();
    if (!box) throw new Error("No .mdxeditor boundingBox");

    // Click in the empty lower area below the first line
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 20);
    await page.keyboard.type("Texto desde area vacia");
    await expect(editorPane(page)).toContainText("Texto desde area vacia");
  });
});
