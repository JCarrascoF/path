import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  createChildUi,
  renameDocUi,
  docRow,
  docNameButton,
} from "../helpers/project";
import { collectConsole, warningsMatching } from "../helpers/console";

/** §4 — R9, R10, R11, T7, T8; §12 — T26 */

test.describe("Tree", () => {
  test("T7: expand/collapse a node with children", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "H1");
    await createChildUi(page, "A");

    await expect(docNameButton(page, "H1")).toBeVisible();
    const a = docRow(page, "A");
    await a.getByRole("button", { name: "Colapsar" }).click();
    await expect(docNameButton(page, "H1")).not.toBeVisible();
    await a.getByRole("button", { name: "Expandir" }).click();
    await expect(docNameButton(page, "H1")).toBeVisible();
  });

  test("T8: docs are listed in creation order", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    for (const name of ["Uno", "Dos", "Tres"]) {
      await createDocUi(page);
      await renameDocUi(page, "Nuevo documento", name);
    }
    const titles = await page
      .locator("aside")
      .getByRole("button")
      .filter({ hasText: /^(Uno|Dos|Tres)$/ })
      .evaluateAll((els: Element[]) =>
        els.map((el) => (el as HTMLElement).title)
      );
    expect(titles).toEqual(["Uno", "Dos", "Tres"]);
  });

  test("T26: 20 docs list fully and no React key warning", async ({ page }) => {
    const console_ = collectConsole(page);
    await gotoApp(page);
    await createProjectUi(page, "P1");

    // T26 (spec): create 20 docs, each with its own title.
    const TOTAL = 20;
    for (let i = 1; i <= TOTAL; i++) {
      await createDocUi(page);
      await renameDocUi(page, "Nuevo documento", `Doc ${i}`);
    }

    // One node with two children -> renderChildren's children.map renders a
    // second multi-item list one level down (catches the nested .map too).
    await createChildUi(page, "Doc 1");
    await renameDocUi(page, "Nuevo documento", "H1");
    await createChildUi(page, "Doc 1");
    await renameDocUi(page, "Nuevo documento", "H2");

    // The tree lists all 20 root docs (qualitative perf: no UI freeze).
    for (let i = 1; i <= TOTAL; i++) {
      await expect(docNameButton(page, `Doc ${i}`)).toBeVisible();
    }

    // React 18.3.1 (Next.js dev) emits the key warning via console.error with
    // the exact text 'Each child in a list should have a unique "key" prop.'
    // Match the stable fragment.
    const keyWarnings = warningsMatching(console_, 'unique "key"');
    expect(keyWarnings).toEqual([]);
  });
});
