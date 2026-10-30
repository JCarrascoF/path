import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  createChildUi,
  renameDocUi,
  docRow,
  docNameButton,
  openDocDeleteDialog,
  confirmDialogConfirm,
  confirmDialogCancel,
} from "../helpers/project";

/** §7 — R16, R17, R18, T12, T13, T14 */

test.describe("Delete doc", () => {
  test("T12: leaf doc — no-hijos wording, cancel keeps it, confirm removes it", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Solo");

    await openDocDeleteDialog(page, "Solo");
    await expect(page.locator("[role=dialog]")).toContainText(
      `Se eliminará "Solo".`
    );
    await confirmDialogCancel(page);
    await expect(docRow(page, "Solo")).toBeVisible();

    await openDocDeleteDialog(page, "Solo");
    await confirmDialogConfirm(page);
    await expect(docNameButton(page, "Solo")).toHaveCount(0);
  });

  test("T13: doc with 2 children — cascada wording, full subtree removed", async ({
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

    await openDocDeleteDialog(page, "Padre");
    await expect(page.locator("[role=dialog]")).toContainText(
      `Se eliminará "Padre" y sus 2 descendiente(s).`
    );
    await confirmDialogConfirm(page);
    await expect(docNameButton(page, "Padre")).toHaveCount(0);
    await expect(docNameButton(page, "H1")).toHaveCount(0);
    await expect(docNameButton(page, "H2")).toHaveCount(0);
  });

  test("T14: deleting the selected doc back to placeholder", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    await openDocDeleteDialog(page, "Nuevo documento");
    await confirmDialogConfirm(page);
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });
});