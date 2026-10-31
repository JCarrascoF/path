import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  createChildUi,
  renameDocUi,
  docNameButton,
  header,
  projectRow,
} from "../helpers/project";

/** docs/ground/spec/doc-breadcrumb.md — T1–T4 */

test.describe("Doc breadcrumb", () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P");
  });

  test("T1: doc raíz A seleccionado → header muestra 'P / A'", async ({
    page,
  }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");

    // The breadcrumb renders <span>P</span><span>/</span><span>A</span>, so
    // the concatenated text is "P/A" (no spaces around the slashes).
    const crumb = header(page);
    await expect(crumb).toHaveText("P/A");
  });

  test("T2: A > B, B seleccionado → header muestra 'P / A / B'", async ({
    page,
  }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "B");

    await expect(header(page)).toHaveText("P/A/B");
  });

  test("T3: proyecto P activo sin doc seleccionado → header no muestra breadcrumb", async ({
    page,
  }) => {
    // doc-breadcrumb.md R3: sin doc seleccionado, el header no muestra el
    // breadcrumb. El proyecto P sigue visible en el sidebar.
    await expect(page.locator("header nav")).toHaveCount(0);
    await projectRow(page, "P").waitFor({ state: "visible" });
  });

  test("T4: A > B > C, C seleccionado → header muestra 'P / A / B / C'", async ({
    page,
  }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "B");
    await createChildUi(page, "B");
    await renameDocUi(page, "Nuevo documento", "C");

    await expect(header(page)).toHaveText("P/A/B/C");
  });
});
