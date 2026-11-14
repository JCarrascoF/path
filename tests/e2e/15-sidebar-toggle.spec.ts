import { test, expect } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  editorPane,
  header,
} from "../helpers/project";

/** docs/ground/spec/sidebar-toggle.md — T1 (R1, R3, R4) */

test.describe("Sidebar toggle", () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P");
    await createDocUi(page);
  });

  test("T1: toggle ≡ muestra/oculta el sidebar; Escape NO cierra", async ({
    page,
  }) => {
    // Estado inicial: visible (R1)
    const btn = page.getByRole("button", { name: "Ocultar barra lateral" });
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("aside")).toHaveClass(/w-64/);

    // Ocultar: click en el botón (R1)
    await btn.click();
    const hiddenBtn = page.getByRole("button", {
      name: "Mostrar barra lateral",
    });
    await expect(hiddenBtn).toBeVisible();
    await expect(hiddenBtn).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("aside")).toHaveClass(/w-0/);

    // El contenido sigue visible con la sidebar oculta (R4)
    await expect(header(page)).toBeVisible();
    await expect(editorPane(page)).toBeVisible();

    // Mostrar: click de nuevo (R1)
    await hiddenBtn.click();
    const shownBtn = page.getByRole("button", {
      name: "Ocultar barra lateral",
    });
    await expect(shownBtn).toBeVisible();
    await expect(shownBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("aside")).toHaveClass(/w-64/);

    // Escape: NO cierra la sidebar (R4)
    await page.keyboard.press("Escape");
    const escBtn = page.getByRole("button", { name: "Ocultar barra lateral" });
    await expect(escBtn).toBeVisible();
    await expect(escBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("aside")).toHaveClass(/w-64/);
  });
});
