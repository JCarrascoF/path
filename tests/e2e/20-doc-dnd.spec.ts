import { test, expect, Page } from "../helpers/db-fixture";
import type { Locator } from "@playwright/test";
import {
  gotoApp,
  createProjectUi,
  selectProject,
  createDocUi,
  createChildUi,
  renameDocUi,
  docNameButton,
} from "../helpers/project";

/** docs/ground/spec/doc-dnd.md — T1–T8 */

const ROW = (page: Page, title: string): Locator =>
  docNameButton(page, title).locator(
    "xpath=ancestor::div[contains(@class,'group') and @data-doc-id]"
  );

/**
 * Pointer drag for dnd-kit PointerSensor (activationConstraint distance: 5),
 * using slow real mouse moves with intermediate pauses so every step
 * registers a pointermove before the next one.
 */
async function dragTo(page: Page, from: Locator, to: Locator): Promise<void> {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("missing bounding box");
  const sx = a.x + 4; // edge of row: avoids the name button overlay
  const sy = a.y + a.height / 2;
  const ex = b.x + b.width / 2;
  const ey = b.y + b.height / 2;

  await page.mouse.move(sx, sy);
  await page.mouse.down();
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(sx + ((ex - sx) * i) / steps, sy + ((ey - sy) * i) / steps);
    await page.waitForTimeout(30);
    if (i % 5 === 0) await page.waitForTimeout(150);
  }
  await page.mouse.up();
}

async function threeRootDocs(page: Page) {
  for (const name of ["A", "B", "C"]) {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", name);
  }
}

function order(page: Page): Promise<string[]> {
  return page
    .locator("aside [data-doc-id]")
    .filter({ has: page.locator("button[title='A'], button[title='B'], button[title='C']") })
    .evaluateAll((rows: Element[]) =>
      rows
        .map((row) => row.querySelector("button[title]")?.getAttribute("title"))
        .filter((t): t is string => !!t)
    );
}

/** paddingLeft of the doc name button (indent depth). */
function indent(page: Page, title: string): Promise<number> {
  return docNameButton(page, title).evaluate((el) => {
    const row = el.closest("[data-doc-id]");
    return parseFloat(getComputedStyle(row?.parentElement ?? el).paddingLeft);
  });
}

test.describe("Doc DnD", () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
  });

  test("T1: drag A onto C reorders to B, C, A; selection unchanged", async ({ page }) => {
    await threeRootDocs(page);
    // Seleccionamos B para verificar que no cambia (R2).
    await docNameButton(page, "B").click();
    await dragTo(page, ROW(page, "A"), ROW(page, "C"));
    await expect.poll(() => order(page)).toEqual(["B", "C", "A"]);
    // La selección sigue siendo B (R2): highlight azul en la fila de B.
    await expect(ROW(page, "B")).toHaveClass(/bg-blue-100/);
  });

  test("T2: drop in the same position fires no backend request", async ({ page }) => {
    await threeRootDocs(page);
    let patchCount = 0;
    await page.on("request", (req) => {
      if (req.method() === "PATCH" && /\/api\/docs\/[^/]+\/move/.test(req.url()))
        patchCount++;
    });
    await dragTo(page, ROW(page, "A"), ROW(page, "A"));
    // Sin cambio de orden y sin petición al backend.
    await expect(order(page)).resolves.toEqual(["A", "B", "C"]);
    expect(patchCount).toBe(0);
  });

  test("T3: drag D onto B makes D a child of B; tree shows A > [B > D, C]", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "B");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "C");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "D");

    const moveResponsePromise = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && /\/api\/docs\/[^/]+\/move$/.test(response.url())
    );
    await dragTo(page, ROW(page, "D"), ROW(page, "B"));
    const moveResponse = await moveResponsePromise;
    expect(moveResponse.ok()).toBeTruthy();

    // Confirmar la relación persistida por ID, no solo la profundidad visual.
    const projects = (await (await page.request.get("/api/projects")).json()) as { id: string; name: string }[];
    const project = projects.find((p) => p.name === "P1");
    if (!project) throw new Error("P1 not found");
    const docs = (await (await page.request.get(`/api/projects/${project.id}`)).json()).docs as {
      id: string; parentId: string | null;
    }[];
    const bId = await ROW(page, "B").getAttribute("data-doc-id");
    const dId = await ROW(page, "D").getAttribute("data-doc-id");
    expect(docs.find((doc) => doc.id === dId)?.parentId).toBe(bId);

    // Esperar a que React Query refleje el movimiento en el árbol visible.
    await expect.poll(async () => (await indent(page, "D")) > (await indent(page, "B"))).toBe(true);
    const aIndent = await indent(page, "A");
    expect(aIndent).toBeLessThan(await indent(page, "D"));
  });

  test("T4: dragging A onto its child B is an invalid target (opacity 0.4, no move)", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "B");

    const a = await ROW(page, "A").boundingBox();
    const b = await ROW(page, "B").boundingBox();
    if (!a || !b) throw new Error("missing bounding box");
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 6, a.y + a.height / 2, { steps: 2 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
    // Durante el drag, B está invalidado.
    await page.waitForTimeout(100);
    await expect(ROW(page, "B")).toHaveCSS("opacity", "0.4");
    await page.mouse.up();
    // Sin movimiento: B sigue siendo hijo de A.
    expect(await indent(page, "B")).toBeGreaterThan(await indent(page, "A"));
  });

  /** Drop target for a project in the sidebar: the ProjectDrop div rendered by DocTree. */
  const projDrop = (page: Page, name: string): Locator =>
    page
      .locator("aside [class*='mt-1']")
      .filter({ has: page.getByText(name, { exact: true }) })
      .first();

  test("T5: drag A onto P2 name moves A to P2 root; selecting P2 shows it", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createProjectUi(page, "P2");
    await selectProject(page, "P1");

    const p2row = projDrop(page, "P2");
    const moveResponsePromise = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && /\/api\/docs\/[^/]+$/.test(response.url())
    );
    await dragTo(page, ROW(page, "A"), p2row);
    expect((await moveResponsePromise).ok()).toBeTruthy();

    // Volver a P1: ya no tiene docs.
    await selectProject(page, "P1");
    await expect(page.locator("aside [data-doc-id]")).toHaveCount(0);
    // P2 activo: A está en su raíz.
    await selectProject(page, "P2");
    await expect(ROW(page, "A")).toHaveCount(1);
    const aIndent = await indent(page, "A");
    expect(aIndent).toBeLessThan(8);
  });

  test("T6: drag A onto P2 name moves A to P2 root alongside B", async ({ page }) => {
    // P1: doc A
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    // P2: doc B (seleccionar P2 antes de crear B)
    await createProjectUi(page, "P2");
    await selectProject(page, "P2");
    // Wait until P2 is the active project (navigation shows P2)
    await expect(page.locator("nav").filter({ hasText: "P2" })).toBeVisible({ timeout: 5000 });
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "B");
    // Volver a P1 para arrastrar.
    await selectProject(page, "P1");

    // Se suelta en P2; espera el movimiento antes de navegar al proyecto destino.
    const moveResponsePromise = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && /\/api\/docs\/[^/]+$/.test(response.url())
    );
    await dragTo(page, ROW(page, "A"), projDrop(page, "P2"));
    const moveResponse = await moveResponsePromise;
    expect(moveResponse.ok()).toBeTruthy();

    const projects = (await (await page.request.get("/api/projects")).json()) as { id: string; name: string }[];
    const project = projects.find((p) => p.name === "P2");
    if (!project) throw new Error("P2 not found");
    const docs = (await (await page.request.get(`/api/projects/${project.id}`)).json()).docs as {
      title: string; parentId: string | null;
    }[];
    expect(docs.find((doc) => doc.title === "A")?.parentId).toBeNull();
    expect(docs.find((doc) => doc.title === "B")?.parentId).toBeNull();

    await selectProject(page, "P2");
    await expect(page.locator("nav")).toContainText("P2");
    await expect.poll(() => ROW(page, "A").count()).toBe(1);
    await expect.poll(() => ROW(page, "B").count()).toBe(1);
    // A está en la raíz de P2 (R8: se inserta al final de la raíz).
    const aIndent = await indent(page, "A");
    const bIndent = await indent(page, "B");
    expect(aIndent).toEqual(bIndent);
  });

  test("T7: doc row has no ↑/↓ buttons; shows + and ✕", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    const row = ROW(page, "A");
    await expect(row.locator("button[title='Subir']")).toHaveCount(0);
    await expect(row.locator("button[title='Bajar']")).toHaveCount(0);
    await expect(row.locator("button[title='Crear sub-doc']")).toHaveCount(1);
    await expect(row.locator("button[title='Eliminar']")).toHaveCount(1);
  });

  test("T8: dragging B does not change the selection of A", async ({ page }) => {
    await threeRootDocs(page);
    await docNameButton(page, "A").click();
    await dragTo(page, ROW(page, "B"), ROW(page, "C"));
    // A sigue seleccionado (R11).
    await expect(ROW(page, "A")).toHaveClass(/bg-blue-100/);
  });
});
