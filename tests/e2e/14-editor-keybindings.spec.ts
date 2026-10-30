import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  typeInEditor,
  saveIndicator,
} from "../helpers/project";

/** §9 — R25, R26, T18, T19 */

test.describe("Editor keybindings", () => {
  test("T18: Ctrl+Enter forces immediate save", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    await typeInEditor(page, "forzado");
    await page.keyboard.press("Control+Enter");
    await expect(saveIndicator(page, "guardado")).toBeVisible({
      timeout: 5_000,
    });
  });

  // T19 aplazado: MDXEditor no renderiza una search bar visible (solo
  // searchPlugin + CSS.highlights). Ver IDEAS.md #15.
  test.fixme("T19: Ctrl+K toggles the search box", async ({ page }) => {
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
