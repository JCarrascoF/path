import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  selectProject,
  createDocUi,
  docRow,
  docNameButton,
} from "../helpers/project";

/** §2 — R4, R5, T3, T4 */

test.describe("Select project", () => {
  test("T3: selecting a different project shows its docs", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await createProjectUi(page, "P2");
    await selectProject(page, "P2");
    await expect(page.locator("header nav")).not.toBeVisible();
    await expect(docRow(page, "Nuevo documento")).toHaveCount(0);
    await selectProject(page, "P1");
    await expect(page.locator("header nav")).toContainText("P1");
    await expect(docNameButton(page, "Nuevo documento")).toBeVisible();
  });

  test("T4: switching project clears the selected doc", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await createProjectUi(page, "P2");
    await selectProject(page, "P1");
    await docNameButton(page, "Nuevo documento").click();
    await expect(page.locator("header nav")).toContainText("Nuevo documento");
    await selectProject(page, "P2");
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });
});
