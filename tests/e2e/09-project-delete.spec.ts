import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  renameDocUi,
  projectRow,
} from "../helpers/project";

/** §8 — R19, T15 */

test.describe("Delete project", () => {
  test("T15: deleting a project removes it and its docs", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "D1");

    await projectRow(page, "P1")
      .locator("button[aria-label='Borrar proyecto P1']")
      .click();
    await expect(page.locator("[role=dialog]")).toContainText("P1");
    await expect(page.locator("[role=dialog]")).toContainText(
      "todos sus documentos"
    );
    const deleted = page.waitForResponse(
      (response) =>
        response.url().includes("/api/projects/") &&
        response.request().method() === "DELETE"
    );
    await page.locator("[role=dialog]").getByRole("button", { name: "Borrar" }).click();
    expect((await deleted).status()).toBe(204);

    await expect(projectRow(page, "P1")).toHaveCount(0);
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
    await expect(page.locator("btn[title='D1'], button[title='D1']")).toHaveCount(0);
  });
});
