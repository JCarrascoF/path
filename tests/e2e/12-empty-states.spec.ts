import { test, expect } from "../helpers/db-fixture";
import { gotoApp, projectRow } from "../helpers/project";

/** §11 — R30, T24 */

test.describe("Empty states", () => {
  test("T24: no projects → placeholder", async ({ page }) => {
    await gotoApp(page);
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });

  test("R30: project selected but no doc → placeholder", async ({ page }) => {
    await gotoApp(page);
    const base = "http://localhost:3000";
    const res = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Solo" }),
    });
    expect(res.ok).toBeTruthy();
    await page.goto("/");
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
    await projectRow(page, "Solo").getByRole("button").first().click();
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });
});
