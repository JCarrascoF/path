/**
 * docs/ground/spec/doc-tree.md — T1–T30 (R1–R31, X1–X12).
 *
 * Árbol de documentos del proyecto activo: crear, expandir, seleccionar,
 * renombrar, eliminar, reordenar y mover (drag & drop), breadcrumb del
 * documento activo, persistencia de la selección y verificación API-level del
 * endpoint de move. Los proyectos están en 10-project-tree.spec.ts.
 */
import { test, expect, Page } from "../helpers/db-fixture";
import type { Locator, Response } from "@playwright/test";
import {
  gotoApp,
  createProjectUi,
  selectProject,
  createDocUi,
  createChildUi,
  renameDocUi,
  docRow,
  docNameButton,
  header,
  projectRow,
  typeInEditor,
  openDocDeleteDialog,
  confirmDialogConfirm,
  confirmDialogCancel,
} from "../helpers/project";
import { collectConsole, warningsMatching } from "../helpers/console";
import { createProject, createDoc, getBaseUrl } from "../helpers/api";

/* ---------------------------------------------------------------- helpers */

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
  if (!a) throw new Error("missing source bounding box");
  const sx = a.x + 4; // edge of row: avoids the name button overlay
  const sy = a.y + a.height / 2;

  await page.mouse.move(sx, sy);
  await page.waitForTimeout(50);
  await page.mouse.down();
  // Activate PointerSensor (distance: 5) so drag-only drop targets (ProjectDrop) mount.
  const ax = sx + 6;
  const ay = sy + 6;
  await page.mouse.move(ax, ay);
  await page.waitForTimeout(50);

  const b = await to.boundingBox({ timeout: 2000 }).catch(() => null);
  if (!b) {
    await page.mouse.up();
    return;
  }
  const ex = b.x + b.width / 2;
  const ey = b.y + b.height / 2;

  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(ax + ((ex - ax) * i) / steps, ay + ((ey - ay) * i) / steps);
    await page.waitForTimeout(30);
    if (i % 5 === 0) await page.waitForTimeout(150);
  }
  // Dejar que dnd-kit registre el destino antes de soltar.
  await page.waitForTimeout(150);
  await page.mouse.up();
}

/**
 * Arrastra y espera el `PATCH` de movimiento, reintentando el gesto. Bajo carga
 * el drop puede resolverse antes de que dnd-kit registre el destino; sin esto el
 * test falla por timeout del `waitForResponse`, no por un defecto de la app.
 */
async function dragUntilMove(
  page: Page,
  from: Locator,
  to: Locator,
  pattern: RegExp
): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pending = page
      .waitForResponse(
        (response) =>
          response.request().method() === "PATCH" && pattern.test(response.url()),
        { timeout: 6000 }
      )
      .catch(() => null);
    await dragTo(page, from, to);
    const response = await pending;
    if (response) return response;
  }
  throw new Error(`drag from ${await from.getAttribute("data-doc-id")} produced no move request`);
}

async function threeRootDocs(page: Page) {
  for (const name of ["A", "B", "C"]) {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", name);
  }
}

async function threeDocsWithProject(page: Page) {
  await createProjectUi(page, "P1");
  await threeRootDocs(page);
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

/** Drop target for a project in the sidebar: the ProjectDrop div rendered by DocTree. */
const projDrop = (page: Page, name: string): Locator =>
  page
    .locator("aside [class*='mt-1']")
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();

/* ------------------------------------------------------------ creación §1 */

test.describe("Create doc", () => {
  test("T1: new doc is titled 'Nuevo documento' and opens the editor", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(docRow(page, "Nuevo documento")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    await expect(page.locator("header nav")).toContainText("Nuevo documento");
  });

  test("T2: + on a node creates an indented child titled 'Nuevo documento'", async ({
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

/* -------------------------------------------------------------- árbol §2 */

test.describe("Tree", () => {
  test("T3: expand/collapse a node with children", async ({ page }) => {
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

  test("T4: docs are listed in creation order", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    for (const name of ["Uno", "Dos", "Tres"]) {
      await createDocUi(page);
      await renameDocUi(page, "Nuevo documento", name);
    }
    const titles = await page
      .locator("aside button[title]")
      .filter({ hasText: /^(Uno|Dos|Tres)$/ })
      .evaluateAll((els: Element[]) =>
        els.map((el) => (el as HTMLElement).title)
      );
    expect(titles).toEqual(["Uno", "Dos", "Tres"]);
  });
});

/* ------------------------------------------- selección y persistencia §3 */

test.describe("Persistence", () => {
  test("T5: selected project and doc survive a reload", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Mi doc");
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();

    await page.reload();
    await expect(page.locator("header nav")).toContainText("P1");
    await expect(page.locator("header nav")).toContainText("Mi doc");
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible({ timeout: 10_000 });
  });

  test("T6: persisted project no longer exists → clean state", async ({ page }) => {
    const base = getBaseUrl();
    const project = await createProject(base, "P1");
    const doc = await createDoc(base, project.id, "Mi doc");

    await page.goto("/ground");
    await page.evaluate((state) => localStorage.setItem("ground.state", JSON.stringify(state)), {
      projectId: project.id,
      docId: doc.id,
    });
    const res = await fetch(`${base}/api/projects/${project.id}`, { method: "DELETE" });
    expect(res.ok).toBeTruthy();

    await page.goto("/ground");
    await expect(page.locator("text=Selecciona un documento")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("T7: project selected but no doc → placeholder", async ({ page }) => {
    await gotoApp(page);
    const base = getBaseUrl();
    const res = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Solo" }),
    });
    expect(res.ok).toBeTruthy();
    await page.goto("/ground");
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
    await projectRow(page, "Solo").getByRole("button").first().click();
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });
});

/* ---------------------------------------------------------- renombrar §4 */

test.describe("Rename doc", () => {
  test("T8: double-click renames, Enter commits", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Notas");
    await expect(docRow(page, "Notas")).toBeVisible();
    await expect(page.locator("header nav")).toContainText("Notas");
    await expect(docNameButton(page, "Nuevo documento")).toHaveCount(0);
  });

  test("T9: empty rename keeps the old title", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Notas");
    const input = page.locator("aside .group input");
    await docNameButton(page, "Notas").dblclick();
    await input.fill("");
    await input.press("Enter");
    await expect(docRow(page, "Notas")).toBeVisible();
  });
});

/* ---------------------------------------------------------- breadcrumb §5 */

test.describe("Doc breadcrumb", () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P");
  });

  test("T10: doc raíz A seleccionado → header muestra 'P / A'", async ({
    page,
  }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");

    // The breadcrumb renders <span>P</span><span>/</span><span>A</span>, so
    // the concatenated text is "P/A" (no spaces around the slashes).
    await expect(header(page)).toHaveText("P/A");
  });

  test("T11: A > B, B seleccionado → header muestra 'P / A / B'", async ({
    page,
  }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createChildUi(page, "A");
    await renameDocUi(page, "Nuevo documento", "B");

    await expect(header(page)).toHaveText("P/A/B");
  });

  test("T12: proyecto P activo sin doc seleccionado → header no muestra breadcrumb", async ({
    page,
  }) => {
    // doc-tree.md R15: sin doc seleccionado, el header no muestra el
    // breadcrumb. El proyecto P sigue visible en el sidebar.
    await expect(page.locator("header nav")).toHaveCount(0);
    await projectRow(page, "P").waitFor({ state: "visible" });
  });

  test("T13: A > B > C, C seleccionado → header muestra 'P / A / B / C'", async ({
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

/* ------------------------------------------------------------ eliminar §6 */

test.describe("Delete doc", () => {
  test("T14: leaf doc — no-hijos wording, cancel keeps it, confirm removes it", async ({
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

  test("T15: doc with 2 children — cascada wording, full subtree removed", async ({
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

  test("T16: deleting the selected doc back to placeholder", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    await openDocDeleteDialog(page, "Nuevo documento");
    await confirmDialogConfirm(page);
    await expect(page.locator("text=Selecciona un documento")).toBeVisible();
  });
});

/* ----------------------------------------------------------- drag & drop §7–§10 */

test.describe("Doc DnD", () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
  });

  test("T17: drag A onto C reorders to B, C, A; selection unchanged", async ({ page }) => {
    await threeRootDocs(page);
    // Seleccionamos B para verificar que no cambia (R21).
    await docNameButton(page, "B").click();
    await dragTo(page, ROW(page, "A"), ROW(page, "C"));
    await expect.poll(() => order(page)).toEqual(["B", "C", "A"]);
    // La selección sigue siendo B (R21).
    await expect(ROW(page, "B")).toHaveClass(/bg-surface-hover/);
  });

  test("T18: drop in the same position fires no backend request", async ({ page }) => {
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

  test("T19: drag D onto B makes D a child of B; tree shows A > [B > D, C]", async ({ page }) => {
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

  test("T20: dragging A onto its child B is an invalid target (opacity 0.4, no move)", async ({ page }) => {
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
    await expect(ROW(page, "B")).toHaveCSS("opacity", "0.4");
    await page.mouse.up();
    // Sin movimiento: B sigue siendo hijo de A.
    expect(await indent(page, "B")).toBeGreaterThan(await indent(page, "A"));
  });

  test("T21: drag A onto P2 name moves A to P2 root; selecting P2 shows it", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    await createProjectUi(page, "P2");
    await selectProject(page, "P1");

    const p2row = projDrop(page, "P2");
    const moveResponse = await dragUntilMove(page, ROW(page, "A"), p2row, /\/api\/docs\/[^/]+$/);
    expect(moveResponse.ok()).toBeTruthy();

    // Volver a P1: ya no tiene docs.
    await selectProject(page, "P1");
    await expect(page.locator("aside [data-doc-id]")).toHaveCount(0);
    // P2 activo: A está en su raíz.
    await selectProject(page, "P2");
    await expect(ROW(page, "A")).toHaveCount(1);
    const aIndent = await indent(page, "A");
    expect(aIndent).toBeLessThan(8);
  });

  test("T22: drag A onto P2 name moves A to P2 root alongside B", async ({ page }) => {
    // P1: doc A
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    // P2: doc B (seleccionar P2 antes de crear B)
    await createProjectUi(page, "P2");
    await selectProject(page, "P2");
    // Wait until P2 is the active project: the P1 doc is no longer listed.
    await expect(ROW(page, "A")).toHaveCount(0);
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "B");
    // Volver a P1 para arrastrar.
    await selectProject(page, "P1");

    // Se suelta en P2; espera el movimiento antes de navegar al proyecto destino.
    const moveResponse = await dragUntilMove(
      page,
      ROW(page, "A"),
      projDrop(page, "P2"),
      /\/api\/docs\/[^/]+$/
    );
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
    await expect(page.locator("header nav")).toContainText("P2");
    await expect.poll(() => ROW(page, "A").count()).toBe(1);
    await expect.poll(() => ROW(page, "B").count()).toBe(1);
    // A está en la raíz de P2 (R27: se inserta al final de la raíz).
    const aIndent = await indent(page, "A");
    const bIndent = await indent(page, "B");
    expect(aIndent).toEqual(bIndent);
  });

  test("T23: doc row has no ↑/↓ buttons; shows + and ✕", async ({ page }) => {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "A");
    const row = ROW(page, "A");
    await expect(row.locator("button[title='Subir']")).toHaveCount(0);
    await expect(row.locator("button[title='Bajar']")).toHaveCount(0);
    await expect(row.locator("button[title='Crear sub-doc']")).toHaveCount(1);
    await expect(row.locator("button[title='Eliminar']")).toHaveCount(1);
  });

  test("T24: dragging B does not change the selection of A", async ({ page }) => {
    await threeRootDocs(page);
    await docNameButton(page, "A").click();
    await dragTo(page, ROW(page, "B"), ROW(page, "C"));
    // A sigue seleccionado (R31).
    await expect(ROW(page, "A")).toHaveClass(/bg-surface-hover/);
  });
});

/* --------------------------------------------------------- rendimiento §11 */

test.describe("Tree performance", () => {
  test("T25: 20 docs list fully and no React key warning", async ({ page }) => {
    const console_ = collectConsole(page);
    await gotoApp(page);
    await createProjectUi(page, "P1");

    // T25 (spec): create 20 docs, each with its own title.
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
    const keyWarnings = warningsMatching(console_, 'unique "key"');
    expect(keyWarnings).toEqual([]);
  });
});

/* ------------------------------------------- verificación API-level §12 */

test.describe("Move doc (API-level)", () => {
  test("T26: moving a doc after its next sibling reorders the level", async ({
    page,
  }) => {
    await gotoApp(page);
    await threeDocsWithProject(page);
    const A = await docNameButton(page, "A").evaluate((el: Element) =>
      (el.closest(".group") as HTMLElement).dataset.docId
    );
    // A (índice 0) → inserta tras su siguiente hermano (índice 1).
    const response = await page.evaluate(
      (id) => fetch(`/api/docs/${id}/move`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSortOrder: 1 }),
      }).then((r) => r.json()),
      A
    );
    expect(response).toEqual({ ok: true });
    const state = await page.evaluate(() => fetch("/api/projects").then((r) => r.json()));
    const projectId = state[0].id;
    const project = await page.evaluate((id) => fetch(`/api/projects/${id}`).then((r) => r.json()), projectId);
    expect(project.docs.map((doc: { title: string }) => doc.title)).toEqual(["B", "A", "C"]);
  });

  test("T27: moving a doc up does not change the parent", async ({ page }) => {
    await gotoApp(page);
    await threeDocsWithProject(page);
    const B = await docNameButton(page, "B").evaluate((el: Element) =>
      (el.closest(".group") as HTMLElement).dataset.docId
    );
    // B (índice 1) → sube un puesto (índice 0).
    const response = await page.evaluate(
      (id) => fetch(`/api/docs/${id}/move`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSortOrder: 0 }),
      }).then((r) => r.json()),
      B
    );
    expect(response).toEqual({ ok: true });
    const projects = await page.evaluate(() => fetch("/api/projects").then((r) => r.json()));
    const project = await page.evaluate((id) => fetch(`/api/projects/${id}`).then((r) => r.json()), projects[0].id);
    expect(project.docs.map((doc: { title: string }) => doc.title)).toEqual(["B", "A", "C"]);
    const pad = async (title: string) =>
      docNameButton(page, title).evaluate((el: Element) =>
        parseFloat(
          getComputedStyle(el).paddingLeft
        )
      );
    expect(await pad("B")).toEqual(await pad("A"));
  });

  test("T28: up on first doc is a no-op", async ({ page }) => {
    await gotoApp(page);
    await threeDocsWithProject(page);
    const A = await docNameButton(page, "A").evaluate((el: Element) =>
      (el.closest(".group") as HTMLElement).dataset.docId
    );
    // A ya está en la posición 0: moverse a 0 no cambia el orden.
    await page.evaluate(
      (id) => fetch(`/api/docs/${id}/move`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSortOrder: 0 }),
      }),
      A
    );
    await expect(order(page)).resolves.toEqual(["A", "B", "C"]);
  });
});

test.describe("Context menu", () => {
  test("T29: right-click on doc opens context menu with rename, duplicate and copy link", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", "Original");
    await typeInEditor(page, "texto base");
    await page.keyboard.press("Control+s");
    await expect(page.locator("header").getByText("guardado")).toBeVisible({ timeout: 5_000 });

    const originalId = await docRow(page, "Original").evaluate(
      (el: Element) => (el.closest(".group") as HTMLElement | null)?.dataset.docId ?? ""
    );
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);

    await docRow(page, "Original").click({ button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Renombrar" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Duplicar" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Copiar enlace" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Eliminar" })).toBeVisible();

    // R33: duplicate creates "Original (copia)" with the same content.
    await menu.getByRole("menuitem", { name: "Duplicar" }).click();
    await expect(docNameButton(page, "Original (copia)")).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("textbox", { name: "editable markdown" }).first()).toContainText(
      "texto base"
    );

    // R34: copy link copies origin/ground?doc=<id> to the clipboard (no navigation).
    await docRow(page, "Original").click({ button: "right" });
    await page.getByRole("menu").getByRole("menuitem", { name: "Copiar enlace" }).click();
    await expect(async () => {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text).toBe(`${getBaseUrl()}/ground?doc=${originalId}`);
    }).toPass({ timeout: 3_000 });

    // Rename from the context menu (R11 via the R32 entry point).
    await docRow(page, "Original (copia)").click({ button: "right" });
    await page.getByRole("menu").getByRole("menuitem", { name: "Renombrar" }).click();
    const input = page.locator("aside .group input");
    await input.fill("Renombrado");
    await input.press("Enter");
    await expect(docNameButton(page, "Renombrado")).toBeVisible();
  });

  test("T30: doc-create-focus-title focuses and selects editor title on create", async ({
    page,
  }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const titleInput = page.getByPlaceholder("Título", { exact: true });
    await expect(titleInput).toBeFocused();
    await page.keyboard.type("Título directo");
    await page.keyboard.press("Enter");
    await expect(docNameButton(page, "Título directo")).toBeVisible();

    // After a successful create, the hidden focus proxy is no longer the active
    // element (it was used only to keep the virtual keyboard open synchronously).
    const proxyStillFocused = await page.evaluate(() => {
      const proxy = document.querySelector('[data-testid="ground-title-focus-proxy"]');
      return proxy === document.activeElement;
    });
    expect(proxyStillFocused).toBe(false);
  });
});
