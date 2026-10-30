import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  renameDocUi,
  typeInEditor,
} from "../helpers/project";
import { createProject, createDoc } from "../helpers/api";

/** §10 — R28, R29, T22, T23 */

test.describe("Persistence", () => {
  test("T22: selected project and doc survive a reload", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Mi doc");
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();

    await page.reload();
    await expect(page.locator("header nav")).toContainText("P1");
    await expect(page.locator("header nav")).toContainText("Mi doc");
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible({ timeout: 10_000 });
  });

  test("T23: persisted project no longer exists → clean state", async ({ page }) => {
    const base = "http://localhost:3000";
    const project = await createProject(base, "P1");
    const doc = await createDoc(base, project.id, "Mi doc");

    await page.goto("/");
    await page.evaluate((state) => localStorage.setItem("ground.state", JSON.stringify(state)), {
      projectId: project.id,
      docId: doc.id,
    });
    const res = await fetch(`${base}/api/projects/${project.id}`, { method: "DELETE" });
    expect(res.ok).toBeTruthy();

    await page.goto("/");
    await expect(page.locator("text=Selecciona un documento")).toBeVisible({
      timeout: 10_000,
    });
  });
});
