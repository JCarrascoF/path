import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  renameProjectUi,
  selectProject,
  projectRow,
} from "../helpers/project";

/** §8 — R20, T16 */

test.describe("Rename project", () => {
  // T16 aplazado: la UI actual no implementa rename de proyecto (R20 ground-view.md).
  // Ver IDEAS.md #17.
  test.fixme("T16: double-click renames, updated in list and header", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await selectProject(page, "P1");
    await expect(projectRow(page, "P1")).toBeVisible();
    await renameProjectUi(page, "P1", "Otro nombre");
    await expect(projectRow(page, "Otro nombre")).toBeVisible();
    await expect(projectRow(page, "P1")).toHaveCount(0);
  });
});
