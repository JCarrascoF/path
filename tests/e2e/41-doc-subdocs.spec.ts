/**
 * docs/ground/spec/doc-subdocs.md — T1–T5 (R1–R12, X1–X3).
 *
 * Subdocumentos en el documento padre: sección derivada bajo el título,
 * visibilidad configurable (`showSubdocs`), bloque `<Subdocs />` en MDX y
 * reactividad frente a cambios en el árbol.
 */
import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  createChildUi,
  renameDocUi,
  docNameButton,
  header,
} from "../helpers/project";

test.describe("Doc subdocs", () => {
  test("T1: parent with children shows derived list below title in order; click opens child", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Padre");
    await createChildUi(page, "Padre");
    await renameDocUi(page, "Nuevo documento", "H1");
    await createChildUi(page, "Padre");
    await renameDocUi(page, "Nuevo documento", "H2");

    await docNameButton(page, "Padre").click();

    const section = page.getByTestId("doc-subdocs-section");
    await expect(section).toBeVisible();
    const items = await section.locator("ul li button").allInnerTexts();
    expect(items).toEqual(["H1", "H2"]);

    await section.getByRole("button", { name: "H2" }).click();
    await expect(header(page)).toContainText("Padre");
    await expect(header(page)).toContainText("H2");
  });

  test("T2: doc without children does not show derived subdocs section", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Solo");

    await expect(page.getByTestId("doc-subdocs-section")).toHaveCount(0);
  });

  test("T3: toggling visibility hides derived list, persists across reload, and can be re-enabled", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Padre");
    await createChildUi(page, "Padre");
    await renameDocUi(page, "Nuevo documento", "H1");

    await docNameButton(page, "Padre").click();
    await expect(page.getByTestId("doc-subdocs-section")).toBeVisible();

    const hiddenReq = page.waitForResponse(
      (res) => res.url().includes("/api/docs/") && res.request().method() === "PUT"
    );
    await page.getByRole("button", { name: "Ajustes del documento" }).click();
    await page.getByRole("menuitem", { name: "Ocultar subdocumentos" }).click();
    expect((await hiddenReq).ok()).toBeTruthy();
    await expect(page.getByTestId("doc-subdocs-section")).toHaveCount(0);

    await page.reload();
    await docNameButton(page, "Padre").click();
    await expect(page.getByTestId("doc-subdocs-section")).toHaveCount(0);

    const shownReq = page.waitForResponse(
      (res) => res.url().includes("/api/docs/") && res.request().method() === "PUT"
    );
    await page.getByRole("button", { name: "Ajustes del documento" }).click();
    await page.getByRole("menuitem", { name: "Mostrar subdocumentos" }).click();
    expect((await shownReq).ok()).toBeTruthy();
    await expect(page.getByTestId("doc-subdocs-section")).toBeVisible();
  });

  test("T4: inserting <Subdocs /> renders children in editor and hides derived section", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Padre");
    await createChildUi(page, "Padre");
    await renameDocUi(page, "Nuevo documento", "H1");

    await docNameButton(page, "Padre").click();
    await expect(page.getByTestId("doc-subdocs-section")).toBeVisible();

    const saveReq = page.waitForResponse(
      (res) => res.url().includes("/api/docs/") && res.request().method() === "PUT"
    );
    await docNameButton(page, "Padre").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Insertar subdocumentos" }).click();
    expect((await saveReq).ok()).toBeTruthy();

    const block = page.getByTestId("mdx-subdocs-block");
    await expect(block).toBeVisible();
    await expect(block.getByRole("button", { name: "H1" })).toBeVisible();
    await expect(page.getByTestId("doc-subdocs-section")).toHaveCount(0);

    await block.getByRole("button", { name: "H1" }).click();
    await expect(header(page)).toContainText("H1");
  });

  test("T5: creating, renaming, and deleting children in sidebar updates list live", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Padre");
    await createChildUi(page, "Padre");
    await renameDocUi(page, "Nuevo documento", "H1");

    await docNameButton(page, "Padre").click();
    const section = page.getByTestId("doc-subdocs-section");
    await expect(section.getByRole("button", { name: "H1" })).toBeVisible();

    // Rename via context menu so Padre stays selected the whole time.
    await docNameButton(page, "H1").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Renombrar" }).click();
    const input = page.locator("aside .group input");
    await input.fill("H1 editado");
    await input.press("Enter");
    await expect(section.getByRole("button", { name: "H1 editado" })).toBeVisible();

    await docNameButton(page, "H1 editado").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Eliminar" }).click();
    await page.locator("[role=dialog]").getByRole("button", { name: "Borrar" }).click();
    await expect(section).toHaveCount(0);
  });
});
