import { test, expect } from "../helpers/db-fixture";
import { gotoApp, createProjectUi, newProjectButton, projectRow } from "../helpers/project";

/** §1 — R1, R2, R3, T1, T2 */

test.describe("Create project", () => {
  test("T1: create a project, it appears and is selected", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    // R3: listed (the project row is visible in the sidebar). When no doc is
    // selected the header shows no breadcrumb (doc-breadcrumb.md R3), so we
    // assert on the sidebar row instead.
    await projectRow(page, "P1").waitFor({ state: "visible" });
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });

  test("T2: empty name does not create a project", async ({ page }) => {
    await gotoApp(page);
    // The app uses window.prompt; returning an empty string (trimmed) skips
    // creation. The observable effect: no project row appears in the sidebar.
    await page.evaluate(() => {
      (window as any).prompt = () => "";
    });
    await newProjectButton(page).click();
    await newProjectButton(page).waitFor({ state: "visible" });
    await expect(page.locator("aside button.font-medium")).toHaveCount(0);
  });
});
