import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  docRow,
} from "../helpers/project";

/** §3 — R6, R8, T5 */

test.describe("Create doc", () => {
  test("T5: new doc is titled 'Nuevo documento' and opens the editor", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(docRow(page, "Nuevo documento")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    await expect(page.locator("header nav")).toContainText("Nuevo documento");
  });
});
