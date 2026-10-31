import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  renameDocUi,
  docRow,
  docNameButton,
} from "../helpers/project";

/** §5 — R12, R13, T9 */

test.describe("Rename doc", () => {
  test("T9: double-click renames, Enter commits", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Notas");
    await expect(docRow(page, "Notas")).toBeVisible();
    await expect(page.locator("header nav")).toContainText("Notas");
    await expect(docNameButton(page, "Nuevo documento")).toHaveCount(0);
  });

  test("T9b: empty rename keeps the old title", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Notas");
    const input = page.locator("aside .group input");
    await docNameButton(page, "Notas").dblclick();
    await input.fill("");
    await input.press("Enter");
    await expect(docRow(page, "Notas")).toBeVisible();
  });
});
