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

/** §3 R7, §4 R9, T6 */

test.describe("Create sub-doc", () => {
  test("T6: + on a node creates an indented child titled 'Nuevo documento'", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");

    const aBtn = docNameButton(page, "A");
    const childBtn = docNameButton(page, "Nuevo documento");
    await expect(childBtn).toBeVisible();

    const pad = async (btn: ReturnType<typeof docNameButton>) =>
      btn.evaluate((el: Element) =>
        parseFloat(
          getComputedStyle(el.parentElement!.parentElement! as HTMLElement).paddingLeft
        )
      );
    expect(await pad(childBtn)).toBeGreaterThan(await pad(aBtn));
  });
});
