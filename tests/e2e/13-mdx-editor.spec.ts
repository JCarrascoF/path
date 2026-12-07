/**
 * docs/ground/spec/mdx-editor.md — T1–T15, T17 (R1–R15, R18–R23, X1–X10).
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
  renameDocUi,
  docNameButton,
  typeInEditor,
  editorPane,
  saveIndicator,
} from "../helpers/project";
import { createHazeApi, gotoHazeCapture } from "../helpers/haze";

/** Selector de modo de editor (`Renderizado | Raw | Split`). */
function modeToggle(page: import("@playwright/test").Page) {
  return page.getByRole("group", { name: "Cambiar modo de editor" });
}

function selectMode(
  page: import("@playwright/test").Page,
  label: "Renderizado" | "Raw" | "Split"
) {
  return modeToggle(page).getByRole("button", { name: label, exact: true });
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

    // Inicial: Renderizado (no hay textarea raw visible)
    await expect(rawPane(page)).not.toBeVisible();

    // Cambiar a Raw (solo textarea visible)
    await selectMode(page, "Raw").click();
    await expect(rawPane(page)).toBeVisible();
    await expect(editorPane(page)).not.toBeVisible();

    // Cambiar a Split (ambos visibles)
    await selectMode(page, "Split").click();
    await expect(rawPane(page)).toBeVisible();
    await expect(editorPane(page)).toBeVisible();

    // Volver a Renderizado
    await selectMode(page, "Renderizado").click();
    await expect(rawPane(page)).not.toBeVisible();
    await expect(editorPane(page)).toBeVisible();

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
    await selectMode(page, "Split").click();
    await rawPane(page).waitFor({ state: "visible" });
    await rawPane(page).fill('<Task title="Mi tarea" />');
    await expect(rawPane(page)).toHaveValue('<Task title="Mi tarea" />');

    // Volver a Renderizado
    await selectMode(page, "Renderizado").click();

    // El componente Task se renderiza como un bloque (no como MDX crudo)
    await expect(editorPane(page)).not.toContainText("<Task");
    await expect(editorPane(page).locator("[data-lexical-decorator]")).toBeVisible();
  });

  test("T8: Task se inserta desde Split (R6)", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    // Switch a Split
    await selectMode(page, "Split").click();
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
    await selectMode(page, "Split").click();
    await expect(page.getByTestId("ground-doc-column")).not.toHaveClass(/max-w-4xl/);
    await selectMode(page, "Renderizado").click();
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
    await selectMode(page, "Split").click();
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
    await selectMode(page, "Split").click();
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

  test("T14: editor-paste-escaped-markdown (R18, X11)", async ({ page }) => {
    const escaped = "\\# Título\n\nTexto con \\*\\*negrita\\*\\* y \\- item";

    await gotoApp(page);
    await createProjectUi(page, "PasteEscapedProj");
    await createDocUi(page);

    const editor = editorPane(page);
    await editor.click();

    const dispatchPaste = async (text: string) => {
      await editor.evaluate((el, payload) => {
        const dt = new DataTransfer();
        dt.setData("text/plain", payload);
        const ev = new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        });
        el.dispatchEvent(ev);
      }, text);
    };

    // 1. Paste opens dialog with Processed / Original preview, Esc cancels
    await dispatchPaste(escaped);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const preview = dialog.getByTestId("escaped-markdown-preview");
    await expect(preview).toContainText("# Título");
    await expect(preview).toContainText("**negrita**");

    await dialog.getByRole("button", { name: "Original" }).click();
    await expect(preview).toContainText("\\# Título");
    await expect(preview).toContainText("\\*\\*negrita\\*\\*");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(editor).not.toContainText("Título");

    // 2. Paste as-is inserts literal text without rendering heading
    await dispatchPaste(escaped);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Pegar tal cual" }).click();
    await expect(dialog).toBeHidden();
    await expect(editor).toContainText("\\# Título");
    await expect(editor.locator("h1")).toHaveCount(0);

    // 3. Clean & paste via "Comparar en split" renders Markdown and persists
    await createProjectUi(page, "PasteEscapedProj2");
    await createDocUi(page);
    await editor.click();
    await dispatchPaste(escaped);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Comparar en split" }).click();
    await expect(dialog).toBeHidden();

    const splitReview = page.getByTestId("escaped-review-split");
    await expect(splitReview).toBeVisible();
    await expect(modeToggle(page)).toBeHidden();
    await expect(
      splitReview.getByTestId("escaped-review-before-rendered").locator("h1")
    ).toHaveCount(0);
    await expect(splitReview.getByTestId("escaped-review-rendered").locator("h1")).toContainText(
      "Título"
    );
    await splitReview.getByRole("button", { name: "Raw", exact: true }).click();
    await expect(splitReview.getByTestId("escaped-review-before")).toContainText("\\# Título");
    await expect(splitReview.getByTestId("escaped-review-markdown")).toContainText("# Título");

    await splitReview.getByRole("button", { name: "Limpiar y pegar" }).click();
    await expect(splitReview).toBeHidden();
    await expect(modeToggle(page)).toBeVisible();
    await expect(editor.locator("h1")).toContainText("Título");
    await expect(editor.locator("strong")).toContainText("negrita");

    await expect(saveIndicator(page, "Guardado")).toBeVisible();
    await page.reload();
    await expect(editorPane(page).locator("h1")).toContainText("Título");

    // 4. Raw pane: escaped paste opens dialog and "Pegar tal cual" inserts literal text
    await selectMode(page, "Raw").click();
    const raw = rawPane(page);
    await expect(raw).toBeVisible();
    await raw.click();
    await raw.evaluate((el, payload) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", payload);
      el.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt })
      );
    }, escaped);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Pegar tal cual" })
      .click();
    await expect(raw).toHaveValue(/\\# Título/);
  });

  test("T15: editor-open-escaped-markdown-banner (R19, X11)", async ({ page, request }) => {
    const base = getBaseUrl();
    const extraParagraphs = Array.from({ length: 60 }, (_, i) => `Párrafo de relleno ${i + 1}`).join("\n\n");
    const escapedContent = `\\# Encabezado\n\n\\- Uno\n\\- Dos\n\n\\*\\*Fin\\*\\*\n\n${extraParagraphs}`;
    const proj = await createProject(base, "BannerEscapedProj");
    const docCleanable = await createDoc(base, proj.id, "DocEscaped1");
    const docDismissable = await createDoc(base, proj.id, "DocEscaped2");

    await request.put(`${base}/api/docs/${docCleanable.id}`, {
      data: { contentMdx: escapedContent },
    });
    await request.put(`${base}/api/docs/${docDismissable.id}`, {
      data: { contentMdx: escapedContent },
    });

    await page.goto(`${base}/ground?doc=${docCleanable.id}`);
    const banner = page.getByTestId("escaped-markdown-banner");
    await expect(banner).toBeVisible();

    // Review & clean opens in-place split view and applies clean Markdown + persists
    await banner.getByRole("button", { name: "Revisar y limpiar" }).click();
    const splitReview = page.getByTestId("escaped-review-split");
    await expect(splitReview).toBeVisible();
    await expect(page.getByTestId("ground-doc-column")).toHaveClass(/max-w-4xl/);
    await expect(page.getByTestId("attachment-tray")).toBeHidden();
    // Scrolling the document container keeps the sticky review bar visible and reveals no editor content below
    await page.getByTestId("ground-doc-column").evaluate((el) => {
      const scroller = el.parentElement;
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
    await expect(splitReview.getByRole("button", { name: "Aplicar limpieza" })).toBeInViewport();
    const stickyFlushAtTop = await splitReview.evaluate((el) => {
      const scroller = el.closest(".overflow-y-auto");
      const stickyBar = el.firstElementChild;
      if (!scroller || !stickyBar) return false;
      return (
        Math.abs(stickyBar.getBoundingClientRect().top - scroller.getBoundingClientRect().top) <= 2
      );
    });
    expect(stickyFlushAtTop).toBe(true);
    const matchesColumnBottom = await splitReview.evaluate((el) => {
      const col = el.closest('[data-testid="ground-doc-column"]');
      if (!col) return false;
      const padBottom = parseFloat(getComputedStyle(col).paddingBottom) || 0;
      return (
        Math.abs(el.getBoundingClientRect().bottom + padBottom - col.getBoundingClientRect().bottom) <= 2
      );
    });
    expect(matchesColumnBottom).toBe(true);
    await expect(modeToggle(page)).toBeHidden();
    await expect(
      splitReview.getByTestId("escaped-review-before-rendered").locator("h1")
    ).toHaveCount(0);
    await expect(splitReview.getByTestId("escaped-review-rendered").locator("h1")).toContainText(
      "Encabezado"
    );
    await splitReview.getByRole("button", { name: "Raw", exact: true }).click();
    await expect(splitReview.getByTestId("escaped-review-before")).toContainText("\\# Encabezado");
    const afterTextarea = splitReview.getByTestId("escaped-review-markdown");
    await expect(afterTextarea).toHaveValue(/# Encabezado/);
    await afterTextarea.fill("# Encabezado editado\n\n- Uno\n- Dos\n\n**Fin**");
    await splitReview.getByRole("button", { name: "Aplicar limpieza" }).click();
    await expect(splitReview).toBeHidden();
    await expect(modeToggle(page)).toBeVisible();
    await expect(banner).toBeHidden();
    await expect(editorPane(page).locator("h1")).toContainText("Encabezado editado");
    await expect(saveIndicator(page, "Guardado")).toBeVisible();

    // Dismissing on second doc hides banner and persists dismissal across reload
    await page.goto(`${base}/ground?doc=${docDismissable.id}`);
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Ignorar" }).click();
    await expect(banner).toBeHidden();

    await page.reload();
    await expect(page.getByTestId("escaped-markdown-banner")).toBeHidden();

    // Haze editor (R19): banner on load + Revisar y limpiar applies clean Markdown
    const haze = await createHazeApi(base, escapedContent);
    await page.goto(`/haze/capture?haze=${haze.id}`);
    const hazeBanner = page.getByTestId("escaped-markdown-banner");
    await expect(hazeBanner).toBeVisible();
    await hazeBanner.getByRole("button", { name: "Revisar y limpiar" }).click();
    const hazeDialog = page.getByRole("dialog");
    await expect(hazeDialog).toBeVisible();
    await expect(hazeDialog.getByTestId("escaped-markdown-preview")).toContainText(
      "# Encabezado"
    );
    await hazeDialog.getByRole("button", { name: "Limpiar y aplicar" }).click();
    await expect(hazeBanner).toBeHidden();
    await expect(page.locator(".mdxeditor [contenteditable]")).toContainText("Encabezado");
  });

  test("T16: copiar contenido del documento al portapapeles (R20–R22, X12–X13)", async ({
    page,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const copyBtn = page.getByTestId("ground-copy-content");
    await expect(copyBtn).toBeVisible();
    await expect(copyBtn).toBeDisabled();

    await typeInEditor(page, "# Mi sección");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Texto de prueba");

    await expect(copyBtn).toBeEnabled();
    await copyBtn.click();
    await expect(copyBtn).toHaveAttribute("aria-label", "Contenido copiado");

    await expect(async () => {
      const clip = await page.evaluate(() => navigator.clipboard.readText());
      expect(clip).toContain("# Mi sección");
      expect(clip).toContain("Texto de prueba");
      expect(clip).not.toContain("Nuevo documento");
    }).toPass({ timeout: 3_000 });

    // Failure path (R22): clipboard write rejects -> no success feedback, UI intact.
    await page.waitForTimeout(2_000);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: () => Promise.reject(new Error("denied")),
        configurable: true,
      });
    });
    await copyBtn.click();
    await expect(copyBtn).toHaveAttribute("aria-label", "Copiar contenido");
  });

  test("T17: editor-paste-raw-markdown (R23)", async ({ page }) => {
    const rawMd = [
      "# Project/task/ideas manager",
      "",
      "## gestión de nube de ideas",
      "",
      "Texto con **negrita**.",
    ].join("\n");

    await gotoApp(page);
    await createProjectUi(page, "PasteRawMdProj");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "D1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "D2");

    await docNameButton(page, "D1").click();
    const editor = editorPane(page);
    await editor.click();

    await editor.evaluate((el, payload) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", payload);
      // Simulate real OS/editor copy where plain wrappers also appear in text/html.
      dt.setData("text/html", `<div><span>${payload.replace(/\n/g, "<br>")}</span></div>`);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        })
      );
    }, rawMd);

    // No confirmation dialog; headings render directly in WYSIWYG.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(editor.locator("h1")).toContainText("Project/task/ideas manager");
    await expect(editor.locator("h2")).toContainText("gestión de nube de ideas");

    // Wait for autosave, switch to D2 and back to D1: no escaped-markdown banner.
    await expect(page.getByText("Guardado")).toBeVisible({ timeout: 5000 });
    await docNameButton(page, "D2").click();
    await docNameButton(page, "D1").click();
    await expect(page.getByTestId("escaped-markdown-banner")).toHaveCount(0);
    await expect(editor.locator("h1")).toContainText("Project/task/ideas manager");

    // Verify persisted contentMdx has unescaped `#`.
    await page.getByRole("button", { name: "Raw", exact: true }).click();
    const rawArea = page.locator("main textarea");
    await expect(rawArea).toHaveValue(/# Project\/task\/ideas manager/);
    await expect(rawArea).not.toHaveValue(/\\#/);

    // Isolated `# comentario` in WYSIWYG stays literal (not converted to h1).
    await page.getByRole("button", { name: "Renderizado", exact: true }).click();
    await createDocUi(page);
    await editor.click();
    await editor.evaluate((el, payload) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", payload);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        })
      );
    }, "# comentario aislado");
    await expect(editor.locator("h1")).toHaveCount(0);
    await expect(editor).toContainText("# comentario aislado");

    // Inside a code block the raw-markdown paste stays literal (plugin bails out).
    const codeProject = await createProject(getBaseUrl(), "CodePasteProj");
    const codeDoc = await createDoc(getBaseUrl(), codeProject.id, "CodePaste");
    await page.request.put(`/api/docs/${codeDoc.id}`, {
      data: { contentMdx: "```\nconst x = 1;\n```" },
    });
    await page.goto(`/ground?doc=${codeDoc.id}`);
    await editorPane(page).waitFor({ state: "visible" });
    const codeBlock = page.locator(".mdxeditor textarea");
    await codeBlock.click();
    await editorPane(page).evaluate((el, payload) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", payload);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        })
      );
    }, "# Title\n\nSome **bold** text");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(editorPane(page).locator("h1")).toHaveCount(0);

    // HazeEditor: raw-markdown paste renders directly (R23).
    await gotoHazeCapture(page);
    const hazeEditor = page.locator(".mdxeditor [contenteditable]");
    await hazeEditor.waitFor({ state: "visible" });
    await hazeEditor.click();
    await hazeEditor.evaluate((el, payload) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", payload);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: dt,
        })
      );
    }, rawMd);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(hazeEditor.locator("h1")).toContainText("Project/task/ideas manager");
  });
});
