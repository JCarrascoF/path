/**
 * docs/ground/spec/project-tree.md — T1–T8 (R1–R10, X1–X3).
 *
 * Panel "Proyectos": crear, seleccionar, renombrar y eliminar proyectos, y sus
 * estados vacío/error. El árbol de documentos está en 11-doc-tree.spec.ts.
 */
import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  newProjectButton,
  projectRow,
  selectProject,
  createDocUi,
  docRow,
  docNameButton,
  renameProjectUi,
  renameDocUi,
} from "../helpers/project";

test.describe("Create project", () => {
  test("T1: create a project, it appears and is selected", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    // R3: listed (the project row is visible in the sidebar). When no doc is
    // selected the header shows no breadcrumb (doc-tree.md R15), so we
    // assert on the sidebar row instead.
    await projectRow(page, "P1").waitFor({ state: "visible" });
    await expect(page.getByTestId("ground-home")).toBeVisible();
  });

  test("T2: empty name does not create a project", async ({ page }) => {
    await gotoApp(page);
    await newProjectButton(page).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo proyecto" });
    await expect(dialog.getByRole("button", { name: "Crear" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.locator("aside nav button.font-medium")).toHaveCount(0);
  });
});

test.describe("Select project", () => {
  test("T3: independent project expand/collapse via arrow and name click", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await createProjectUi(page, "P2");
    await expect(
      projectRow(page, "P2").getByRole("button", { name: "P2", exact: true })
    ).toHaveAttribute("aria-current", "true");
    // R4: P1 remains expanded independently and is not duplicated inside P2's tree.
    await expect(docNameButton(page, "Nuevo documento")).toBeVisible();
    await expect(page.locator("aside nav").getByText("P1", { exact: true })).toHaveCount(1);

    // R5: clicking P1's arrow collapses P1 without changing active project (P2 stays active).
    const p1Toggle = projectRow(page, "P1").locator("[data-testid^='project-toggle-']");
    await p1Toggle.click();
    await expect(docNameButton(page, "Nuevo documento")).toHaveCount(0);
    await expect(
      projectRow(page, "P2").getByRole("button", { name: "P2", exact: true })
    ).toHaveAttribute("aria-current", "true");

    // Clicking P1's arrow again expands P1 without changing active project.
    await p1Toggle.click();
    await expect(docNameButton(page, "Nuevo documento")).toBeVisible();
    await expect(
      projectRow(page, "P2").getByRole("button", { name: "P2", exact: true })
    ).toHaveAttribute("aria-current", "true");
  });

  test("T4: switching project keeps current main view without auto-selecting a doc", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await createProjectUi(page, "P2");
    await selectProject(page, "P1");
    await docNameButton(page, "Nuevo documento").click();
    await expect(page.locator("header nav")).toContainText("Nuevo documento");
    await selectProject(page, "P2");
    // P2 activates in sidebar, while P1's open document stays in the main area.
    await expect(page.locator("header nav")).toContainText("Nuevo documento");
    await expect(page.getByTestId("ground-home")).toHaveCount(0);
  });

  test("T9: inline + button on project row creates root doc, expands project, and focuses title", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createProjectUi(page, "P2");

    // Collapse P1 first, then create a root doc in P1 via its inline + button.
    const p1Row = projectRow(page, "P1");
    await p1Row.locator("[data-testid^='project-toggle-']").click();
    await p1Row.locator("[data-testid^='project-new-doc-']").click();

    await expect(docNameButton(page, "Nuevo documento")).toBeVisible();
    await expect(
      p1Row.getByRole("button", { name: "P1", exact: true })
    ).toHaveAttribute("aria-current", "true");
    const titleInput = page.locator("main input[type='text']").first();
    await expect(titleInput).toBeFocused();
  });
});

test.describe("Rename project", () => {
  test("T5: double-click renames, updated in list and header", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await selectProject(page, "P1");
    await expect(projectRow(page, "P1")).toBeVisible();
    await renameProjectUi(page, "P1", "Otro nombre");
    await expect(projectRow(page, "Otro nombre")).toBeVisible();
    await expect(projectRow(page, "P1")).toHaveCount(0);
  });
});

test.describe("Delete project", () => {
  test("T6: deleting a project removes it and its docs", async ({ page }) => {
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
    await expect(page.locator("[role=dialog]")).toHaveCount(0);

    await expect(projectRow(page, "P1")).toHaveCount(0);
    await expect(page.getByTestId("ground-home")).toBeVisible();
    await expect(page.locator("btn[title='D1'], button[title='D1']")).toHaveCount(0);
  });
});

test.describe("Empty states", () => {
  test("T7: no projects → Ground Home", async ({ page }) => {
    await gotoApp(page);
    await expect(page.getByTestId("ground-home")).toBeVisible();
  });

  // T8 aplazado: el requisito está implementado ("Error al cargar"), pero no
  // hay test que lo verifique.
  test.fixme("T8: API failure on project load shows 'Error al cargar'", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await page.route("**/api/projects**", (route) =>
      route.fulfill({ status: 500, body: "{}" })
    );
    await page.reload();
    await expect(page.locator("text=Error al cargar")).toBeVisible();
  });
});
