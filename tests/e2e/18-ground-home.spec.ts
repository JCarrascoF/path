/**
 * Ground — Home (Resume Workspace).
 * Spec: docs/ground/spec/ground-home.md — T1–T7, 1:1.
 */
import { test, expect } from "../helpers/db-fixture";
import { createDoc, createProject, getBaseUrl } from "../helpers/api";

test.describe("Ground — Home", () => {
  test("T1: ground-home-default-entry — /ground without ?doc= shows Ground Home and open sidebar", async ({ page }) => {
    const project = await createProject(getBaseUrl(), "Proyecto A");
    await createDoc(getBaseUrl(), project.id, "Doc Uno");

    await page.goto(`${getBaseUrl()}/ground`);
    await expect(page.getByTestId("ground-home")).toBeVisible();
    await expect(page).not.toHaveURL(/\?doc=/);
    await expect(page.locator("aside")).toHaveClass(/w-64/);
    await expect(page.getByTestId("ground-breadcrumb")).toHaveCount(0);
  });

  test("T2: ground-home-return-from-doc — clicking Ground in header or Inicio in sidebar returns to Home", async ({ page }) => {
    const project = await createProject(getBaseUrl(), "Proyecto A");
    const doc = await createDoc(getBaseUrl(), project.id, "Doc Uno");

    await page.goto(`${getBaseUrl()}/ground?doc=${doc.id}`);
    await expect(page.getByTestId("ground-breadcrumb")).toBeVisible();

    await page.getByTestId("ground-header-home").click();
    await expect(page.getByTestId("ground-home")).toBeVisible();
    await expect(page).not.toHaveURL(/\?doc=/);

    // Open doc again and return via sidebar Inicio button.
    await page.goto(`${getBaseUrl()}/ground?doc=${doc.id}`);
    await expect(page.getByTestId("ground-breadcrumb")).toBeVisible();
    await page.getByTestId("ground-sidebar-home").click();
    await expect(page.getByTestId("ground-home")).toBeVisible();
    await expect(page).not.toHaveURL(/\?doc=/);
  });

  test("T3: ground-home-recent-docs — recent docs ordered by updatedAt with project badge, excerpt, relative date", async ({ page }) => {
    const p1 = await createProject(getBaseUrl(), "Alpha");
    const p2 = await createProject(getBaseUrl(), "Beta");
    const d1 = await createDoc(getBaseUrl(), p1.id, "Doc Antiguo");
    await new Promise((r) => setTimeout(r, 20));
    const d2 = await createDoc(getBaseUrl(), p2.id, "Doc Reciente");
    await page.request.put(`${getBaseUrl()}/api/docs/${d2.id}`, {
      data: { contentMdx: "## Resumen\nContenido **importante** del documento reciente." },
    });

    await page.goto(`${getBaseUrl()}/ground`);
    const recentCards = page.getByTestId("ground-home-recent-card");
    await expect(recentCards).toHaveCount(2);
    const first = recentCards.first();
    await expect(first).toContainText("Doc Reciente");
    await expect(first).toContainText("Beta");
    await expect(first).toContainText("Contenido importante del documento reciente.");
    await expect(first.locator("time")).toHaveAttribute("title", /.+/);
    await expect(recentCards.nth(1)).toContainText("Doc Antiguo");

    // Click opens the doc in editor.
    await first.click();
    await expect(page).toHaveURL(new RegExp(`doc=${d2.id}`));
    await expect(page.getByTestId("ground-breadcrumb")).toContainText("Doc Reciente");
    expect(d1.id).toBeTruthy();
  });

  test("T4: ground-home-project-shelf — clicking project opens latest doc, or creates one if empty", async ({ page }) => {
    const pWithDoc = await createProject(getBaseUrl(), "ConDocs");
    const doc = await createDoc(getBaseUrl(), pWithDoc.id, "Último Doc");
    await createProject(getBaseUrl(), "Vacío");

    await page.goto(`${getBaseUrl()}/ground`);
    const projCards = page.getByTestId("ground-home-project-card");
    await expect(projCards).toHaveCount(2);

    // Project with doc → opens latest doc.
    await projCards.filter({ hasText: "ConDocs" }).click();
    await expect(page).toHaveURL(new RegExp(`doc=${doc.id}`));

    // Return home, click empty project → creates a new doc and opens editor.
    await page.getByTestId("ground-sidebar-home").click();
    await projCards.filter({ hasText: "Vacío" }).click();
    await expect(page).toHaveURL(/\?doc=/);
    await expect(page.getByTestId("ground-breadcrumb")).toContainText("Vacío");
  });

  test("T5: ground-home-quick-new-doc — quick '+ Nuevo documento' with 2 projects opens project picker", async ({ page }) => {
    await createProject(getBaseUrl(), "Uno");
    await createProject(getBaseUrl(), "Dos");

    await page.goto(`${getBaseUrl()}/ground`);
    const home = page.getByTestId("ground-home");
    await home.getByRole("button", { name: "Nuevo documento" }).click();

    const dialog = page.getByRole("dialog", { name: "Elegir proyecto" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Dos/ }).click();

    await expect(page).toHaveURL(/\?doc=/);
    await expect(page.getByTestId("ground-breadcrumb")).toContainText("Dos");
  });

  test("T6: ground-home-empty-state — with 0 projects shows '+ Crear primer proyecto' and transitions", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/ground`);
    const home = page.getByTestId("ground-home");
    await expect(home).toBeVisible();

    await home.getByRole("button", { name: "Crear primer proyecto" }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
    await dialog.getByRole("textbox", { name: "Nombre del proyecto" }).fill("Primer Proyecto");
    await dialog.getByRole("button", { name: "Crear" }).click();

    await expect(page.getByTestId("ground-home-project-card").filter({ hasText: "Primer Proyecto" })).toBeVisible();
  });

  test("T7: ground-home-quick-new-doc-single-project — quick '+ Nuevo documento' with 1 project creates directly without picker", async ({ page }) => {
    await createProject(getBaseUrl(), "Uno");

    await page.goto(`${getBaseUrl()}/ground`);
    const home = page.getByTestId("ground-home");
    await home.getByRole("button", { name: "Nuevo documento" }).click();

    await expect(page).toHaveURL(/\?doc=/);
    await expect(page.getByTestId("ground-breadcrumb")).toContainText("Uno");
    await expect(page.getByRole("dialog", { name: "Elegir proyecto" })).toHaveCount(0);
  });
});
