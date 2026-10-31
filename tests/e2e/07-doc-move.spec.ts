import { test, expect, Page } from "../helpers/db-fixture";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  renameDocUi,
  docNameButton,
} from "../helpers/project";

/**
 * docs/ground/spec/ground-view.md §6 (T10–T11) + T15-edge.
 * Tras doc-dnd.md (R9/X4), el reordenado se hace por drag & drop; la API
 * `PATCH /api/docs/:id/move` sigue siendo la vía de reordenar del endpoint.
 */

async function threeDocs(page: Page) {
  await createProjectUi(page, "P1");
  for (const name of ["A", "B", "C"]) {
    await createDocUi(page);
    await renameDocUi(page, "Nuevo documento", name);
  }
}

function order(page: Page): Promise<string[]> {
  return page
    .locator("aside .group")
    .filter({ has: page.locator("button[title='A']") })
    .or(
      page
        .locator("aside .group")
        .filter({ has: page.locator("button[title='B']") })
    )
    .or(
      page
        .locator("aside .group")
        .filter({ has: page.locator("button[title='C']") })
    )
    .evaluateAll((rows: Element[]) =>
      rows
        .map((row) => row.querySelector("button[title]")?.getAttribute("title"))
        .filter((t): t is string => !!t)
    );
}

test.describe("Move doc (API-level, arrows removed by doc-dnd R9)", () => {
  test("T10: moving a doc after its next sibling reorders the level", async ({
    page,
  }) => {
    await gotoApp(page);
    await threeDocs(page);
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

  test("T11: moving a doc up does not change the parent", async ({ page }) => {
    await gotoApp(page);
    await threeDocs(page);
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

  test("T15-edge: up on first doc is a no-op", async ({ page }) => {
    await gotoApp(page);
    await threeDocs(page);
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
