import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  renameDocUi,
  typeInEditor,
  saveIndicator,
  docNameButton,
} from "../helpers/project";

/** docs/ground/spec/editor-persistence.md — T1–T4 (R1–R6) */

test.describe("Editor save", () => {
  test("T1: typing → dirty → autosave (500ms) → saved, survives reload", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    await typeInEditor(page, "# Hola mundo");
    await expect(
      page.locator("header").getByText(/sin guardar|guardando/)
    ).toBeVisible({ timeout: 3_000 });
    await expect(saveIndicator(page, "guardado")).toBeVisible({
      timeout: 10_000,
    });

    await page.reload();
    // El WYSIWYG renderiza "# Hola mundo" como <h1>Hola mundo</h1>
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toContainText("Hola mundo", {
      timeout: 10_000,
    });
  });

  test("T4: switching docs flushes pending content", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Doc1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Doc2");

    await typeInEditor(page, "contenido uno");
    // Switch before the 500ms debounce; the unmount flush must save Doc1.
    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/docs/") &&
        response.request().method() === "PUT"
    );
    await docNameButton(page, "Doc2").click();
    const response = await saveResponse;
    expect(await response.json()).toMatchObject({ contentMdx: "contenido uno" });
    await expect(page.locator("header nav")).toContainText("Doc2");
  });
});

test.describe("Editor keybindings", () => {
  test("T2: Ctrl+Enter forces immediate save", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    await typeInEditor(page, "forzado");
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "guardado")).toBeVisible({
      timeout: 5_000,
    });
  });

  // T3 aplazado: MDXEditor no renderiza una search bar visible (solo
  // searchPlugin + CSS.highlights).
  test.fixme("T3: Ctrl+K toggles the search box", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await typeInEditor(page, "texto");

    await page.keyboard.press("Control+k");
    await expect(page.locator(".cm-panels")).toBeVisible({ timeout: 3_000 });

    await page.keyboard.press("Control+k");
    await expect(page.locator(".cm-panels")).not.toBeVisible({
      timeout: 3_000,
    });
  });
});
