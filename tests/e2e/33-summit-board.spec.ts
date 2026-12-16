/**
 * docs/summit/spec/board.md — T1–T24 (R1–R17, X1–X7).
 *
 * One test per acceptance criterion, 1:1 with the spec. Card detail, filters and
 * the Ground integration live in their own specs (34-, 35-, ...).
 */
import { test, expect, type Page } from "../helpers/db-fixture";

type ApiCard = {
  id: string;
  title: string;
  completedAt: string | null;
  columnId: string;
};
type ApiColumn = { id: string; name: string; isDone: boolean; cards: ApiCard[] };
type ApiBoard = { columns: ApiColumn[]; archived?: ApiCard[] };

async function getBoard(page: Page): Promise<ApiBoard> {
  const res = await page.request.get(`/api/summit/board?includeArchived=1`);
  return res.json();
}

async function createCard(page: Page, columnId: string, title: string) {
  const res = await page.request.post(`/api/cards`, {
    data: { columnId, title },
  });
  return res.json();
}

function column(page: Page, name: string) {
  return page.locator(`section[aria-label="${name}"]`);
}

function columnMenuButton(page: Page, name: string) {
  return column(page, name).getByRole("button", { name: /Acciones de la columna/ });
}

async function openBoard(page: Page): Promise<void> {
  await page.goto(`/summit`);
  await expect(page.getByTestId("summit-canvas")).toBeVisible();
  await expect(column(page, "Backlog")).toBeVisible();
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 12, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

async function center(locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("Element is not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragInto(
  page: Page,
  from: ReturnType<Page["locator"]>,
  to: ReturnType<Page["locator"]>
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const movePromise = page
      .waitForResponse(
        (r) =>
          (r.url().includes("/api/cards/") || r.url().includes("/api/columns/")) &&
          r.request().method() === "PATCH" &&
          r.ok(),
        { timeout: 3000 }
      )
      .catch(() => null);
    await drag(page, await center(from), await center(to));
    if (await movePromise) return;
  }
  throw new Error("dragInto: expected PATCH move response after 3 attempts");
}

async function reloadBoard(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByTestId("summit-canvas")).toBeVisible();
}

test.describe("Summit board — §1 columns", () => {
  test("T1: column-seed — a fresh board has Backlog, En curso and Hecho (final)", async ({
    page,
  }) => {
    await openBoard(page);
    await expect(page.locator("section[aria-label]")).toHaveCount(3);
    await expect(column(page, "Backlog")).toBeVisible();
    await expect(column(page, "En curso")).toBeVisible();
    await expect(column(page, "Hecho")).toBeVisible();
    await expect(column(page, "Hecho").getByText("final")).toBeVisible();
  });

  test("T2: column-create — + creates an empty column at the end and persists", async ({
    page,
  }) => {
    await openBoard(page);
    await page.getByRole("button", { name: "Nueva columna" }).click();
    await page.getByLabel("Nombre de la nueva columna").fill("Revisión");
    await page.keyboard.press("Enter");
    await expect(column(page, "Revisión")).toBeVisible();

    await reloadBoard(page);
    const labels = await page.$$eval("section[aria-label]", (nodes) =>
      nodes.map((n) => n.getAttribute("aria-label"))
    );
    expect(labels).toEqual(["Backlog", "En curso", "Hecho", "Revisión"]);
    await expect(column(page, "Revisión").getByText("Sin cards")).toBeVisible();
  });

  test("T3: column-menu — ⋯ shows rename, delete and toggle-final on hover and hides", async ({
    page,
  }) => {
    await openBoard(page);
    const trigger = columnMenuButton(page, "En curso");
    // R3: hidden until hover, and no rename dialog before opening.
    await expect(trigger).toHaveCSS("opacity", "0");

    await column(page, "En curso").locator("h2").hover();
    await expect(trigger).toBeVisible();
    await trigger.click();

    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Renombrar" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Borrar columna" })).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Marcar como final" })
    ).toBeVisible();

    // Close by clicking outside (mouse, so the trigger does not keep
    // `:focus-visible`), then check the trigger hides again (R3).
    await page.locator("header").click({ position: { x: 250, y: 10 } });
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toHaveCSS("opacity", "0");
  });

  test("T4: column-reorder — dragging a header reorders and persists", async ({ page }) => {
    await openBoard(page);
    await dragInto(page, column(page, "Hecho").locator("h2"), column(page, "Backlog"));

    const order = async () =>
      page.$$eval("section[aria-label]", (nodes) =>
        nodes.map((n) => n.getAttribute("aria-label"))
      );
    await expect.poll(order).toEqual(["Hecho", "Backlog", "En curso"]);

    await reloadBoard(page);
    await expect.poll(order).toEqual(["Hecho", "Backlog", "En curso"]);
  });

  test("T5: column-delete-move — deleting a column with cards asks for a destination", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    for (const title of ["uno", "dos", "tres"]) await createCard(page, backlog.id, title);
    await reloadBoard(page);

    await columnMenuButton(page, "Backlog").click();
    await page.getByRole("menuitem", { name: "Borrar columna" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Columna destino")).toBeVisible();
    await dialog.getByLabel("Columna destino").selectOption({ label: "En curso" });
    await dialog.getByRole("button", { name: "Borrar" }).click();
    await expect(dialog).toHaveCount(0);

    await expect(column(page, "Backlog")).toHaveCount(0);
    const after = await getBoard(page);
    const target = after.columns.find((c) => c.name === "En curso")!;
    expect(target.cards.map((c) => c.title)).toEqual(["uno", "dos", "tres"]);
  });

  test("T6: column-last — delete is disabled when one column is left", async ({ page }) => {
    await openBoard(page);
    for (const name of ["Backlog", "En curso"]) {
      await columnMenuButton(page, name).click();
      await page.getByRole("menuitem", { name: "Borrar columna" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(column(page, name)).toHaveCount(0);
    }
    await expect(page.locator("section[aria-label]")).toHaveCount(1);

    await columnMenuButton(page, "Hecho").click();
    await expect(page.getByRole("menuitem", { name: "Borrar columna" })).toBeDisabled();
  });
});

test.describe("Summit board — §2 cards", () => {
  test("T7: card-create — a new card lands at the end of its column and persists", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "primera");
    await reloadBoard(page);

    const createRes = page.waitForResponse(
      (r) => r.url().endsWith("/api/cards") && r.request().method() === "POST" && r.ok()
    );
    await column(page, "Backlog")
      .getByRole("button", { name: "Nueva card en Backlog" })
      .click();
    await page.keyboard.type("segunda");
    await page.keyboard.press("Enter");
    await createRes;
    await expect(column(page, "Backlog").locator("[data-dragging]")).toHaveCount(0);

    await reloadBoard(page);
    const cards = (await getBoard(page)).columns.find((c) => c.name === "Backlog")!.cards;
    expect(cards.map((c) => c.title)).toEqual(["primera", "segunda"]);
  });

  test("T8: card-move — dragging a card to another column persists", async ({ page }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "mover");
    await reloadBoard(page);

    await dragInto(
      page,
      column(page, "Backlog").getByText("mover", { exact: true }),
      column(page, "En curso")
    );

    const after = await getBoard(page);
    expect(after.columns.find((c) => c.name === "Backlog")!.cards).toHaveLength(0);
    expect(
      after.columns.find((c) => c.name === "En curso")!.cards.map((c) => c.title)
    ).toEqual(["mover"]);
  });

  test("T9: card-reorder — dragging the last card to the first position persists", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    for (const title of ["uno", "dos", "tres"]) await createCard(page, backlog.id, title);
    await reloadBoard(page);

    await dragInto(
      page,
      column(page, "Backlog").getByText("tres", { exact: true }),
      column(page, "Backlog").getByText("uno", { exact: true })
    );

    await reloadBoard(page);
    const cards = (await getBoard(page)).columns.find((c) => c.name === "Backlog")!.cards;
    expect(cards.map((c) => c.title)).toEqual(["tres", "uno", "dos"]);
  });

  test("T10: card-completed — entering a final column sets completion, leaving clears it", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "terminable");
    await reloadBoard(page);

    await dragInto(
      page,
      column(page, "Backlog").getByText("terminable", { exact: true }),
      column(page, "Hecho")
    );
    let done = (await getBoard(page)).columns.find((c) => c.name === "Hecho")!.cards;
    expect(done[0].completedAt).not.toBeNull();

    await dragInto(
      page,
      column(page, "Hecho").getByText("terminable", { exact: true }),
      column(page, "En curso")
    );
    const reopened = (await getBoard(page)).columns.find((c) => c.name === "En curso")!
      .cards;
    expect(reopened[0].completedAt).toBeNull();
  });

  test("T11: card-archive — archiving removes it from the board and keeps completedAt", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const hecho = board.columns.find((c) => c.name === "Hecho")!;
    await createCard(page, hecho.id, "archivable");
    await reloadBoard(page);

    await column(page, "Hecho")
      .getByRole("button", { name: "Acciones de la card archivable", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Archivar" }).click();
    await expect(column(page, "Hecho").getByText("archivable")).toHaveCount(0);

    // R13 + filtering.md R7: reaparece en la vista de archivadas, en su columna.
    await page.goto(`/summit?archived=1`);
    await expect(
      column(page, "Hecho").locator('[data-archived="true"]', { hasText: "archivable" })
    ).toBeVisible();

    const after = await getBoard(page);
    expect(after.archived?.map((c) => c.title)).toContain("archivable");
    expect(after.archived?.find((c) => c.title === "archivable")!.completedAt).not.toBeNull();
  });

  test("T12: card-batch-archive — selecting three cards archives all three", async ({ page }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    for (const title of ["uno", "dos", "tres"]) await createCard(page, backlog.id, title);
    await reloadBoard(page);

    await expect(column(page, "Backlog").locator("input[type=checkbox]").first()).toBeHidden();
    await column(page, "Backlog")
      .getByRole("button", { name: "Acciones de la card uno", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Seleccionar" }).click();
    for (const title of ["dos", "tres"]) {
      await column(page, "Backlog").getByLabel(`Seleccionar card ${title}`).check();
    }
    await expect(page.getByRole("region", { name: "Acciones de la selección" })).toContainText(
      "3 seleccionada(s)"
    );
    await page.getByRole("button", { name: "Archivar", exact: true }).click();
    await expect(column(page, "Backlog").locator("input[type=checkbox]").first()).toBeHidden();

    const after = await getBoard(page);
    expect(after.columns.find((c) => c.name === "Backlog")!.cards).toHaveLength(0);
    expect(after.archived?.map((c) => c.title).sort()).toEqual(["dos", "tres", "uno"]);
  });

  test("T13: card-delete-archived — permanent delete asks for confirmation", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const card = await createCard(page, backlog.id, "borrable");
    await page.request.post(`/api/cards/${card.id}/archive`);
    await reloadBoard(page);

    await page.goto(`/summit?archived=1`);
    const row = column(page, "Backlog").locator('[data-archived="true"]', {
      hasText: "borrable",
    });
    await row.getByRole("button", { name: "Borrar card borrable" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Borrar" }).click();
    await expect(dialog).toHaveCount(0);

    await expect(row).toHaveCount(0);
    const after = await getBoard(page);
    expect(after.archived?.some((c) => c.id === card.id)).toBe(false);
  });

  test("T14: card-inline-create-and-indicators", async ({ page }) => {
    await page.goto("/summit");
    await page.getByRole("button", { name: "Nueva card en Backlog" }).click();
    const input = page.getByPlaceholder("Título de la card…");
    await expect(input).toBeFocused();
    await input.fill("Cancelada");
    await page.keyboard.press("Escape");
    await expect(page.getByText("Cancelada")).toHaveCount(0);

    await page.getByRole("button", { name: "Nueva card en Backlog" }).click();
    await page.getByPlaceholder("Título de la card…").fill("Card inline");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Card inline")).toBeVisible();
  });

  test("T15: card-delete-active — deleting an active card from menu requires confirmation", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const card = await createCard(page, backlog.id, "borrable-activa");
    await reloadBoard(page);

    await column(page, "Backlog")
      .getByRole("button", { name: "Acciones de la card borrable-activa", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Borrar" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Borrar" }).click();
    await expect(dialog).toHaveCount(0);

    await expect(column(page, "Backlog").getByText("borrable-activa")).toHaveCount(0);
    await reloadBoard(page);
    await expect(column(page, "Backlog").getByText("borrable-activa")).toHaveCount(0);
    const after = await getBoard(page);
    expect(after.columns.flatMap((c) => c.cards).some((c) => c.id === card.id)).toBe(false);
    expect(after.archived?.some((c) => c.id === card.id)).toBe(false);
  });

  test("T16: card-display-prefs — Settings → Summit controls visible card metadata", async ({
    page,
  }) => {
    const projRes = await page.request.post("/api/projects", { data: { name: "P" } });
    const proj = (await projRes.json()) as { id: string };
    const docRes = await page.request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Doc origen" },
    });
    const doc = (await docRes.json()) as { id: string };
    const tagRes = await page.request.post("/api/tags", { data: { name: "ui-tag" } });
    const tag = (await tagRes.json()) as { id: string };

    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const cardRes = await page.request.post("/api/cards", {
      data: {
        columnId: backlog.id,
        title: "Card configurable",
        sourceDocumentId: doc.id,
      },
    });
    const createdCard = (await cardRes.json()) as { id: string };
    await page.request.patch(`/api/cards/${createdCard.id}`, {
      data: { tagIds: [tag.id] },
    });
    await reloadBoard(page);

    const card = column(page, "Backlog")
      .getByText("Card configurable", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]');
    await expect(card.getByText("ui-tag")).toBeVisible();
    await expect(card.getByLabel("Documento de origen")).toHaveCount(0);

    await page.getByRole("button", { name: "Ajustes" }).click();
    await page.getByTestId("settings-tab-summit").click();
    await page.getByLabel("Indicador de documento vinculado").check();
    await page.getByLabel("Tags").uncheck();
    await page.getByRole("button", { name: "Cerrar" }).last().click();

    await expect(card.getByLabel("Documento de origen")).toBeVisible();
    await expect(card.getByText("ui-tag")).toHaveCount(0);

    await reloadBoard(page);
    await expect(card.getByLabel("Documento de origen")).toBeVisible();
    await expect(card.getByText("ui-tag")).toHaveCount(0);
  });

  test("T17: card-batch-activation-and-clear — Cmd/Ctrl+Click, context menu, Esc and Deseleccionar todo", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "sel-1");
    await createCard(page, backlog.id, "sel-2");
    await reloadBoard(page);

    const card1 = column(page, "Backlog")
      .getByText("sel-1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]');
    await card1.click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });

    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await expect(bar).toContainText("1 seleccionada(s)");
    await expect(column(page, "Backlog").getByLabel("Seleccionar card sel-2")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);

    // No hover checkbox when selection is empty; activate via context menu instead
    await card1.hover();
    await expect(column(page, "Backlog").getByLabel("Seleccionar card sel-1")).toHaveCount(0);
    await column(page, "Backlog")
      .getByRole("button", { name: "Acciones de la card sel-1", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Seleccionar" }).click();
    await column(page, "Backlog").getByLabel("Seleccionar card sel-2").check();
    await expect(bar).toContainText("2 seleccionada(s)");

    await bar.getByRole("button", { name: "Deseleccionar todo" }).click();
    await expect(bar).toHaveCount(0);
    await expect(column(page, "Backlog").getByLabel("Seleccionar card sel-1")).toHaveCount(0);
  });

  test("T18: card-batch-move-and-multi-drag — batch move keeps selection and multi-drag drops at target position", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const inProgress = board.columns.find((c) => c.name === "En curso")!;
    const done = board.columns.find((c) => c.name === "Hecho")!;

    await createCard(page, backlog.id, "m1");
    await createCard(page, backlog.id, "m2");
    await createCard(page, inProgress.id, "dest-1");
    await createCard(page, inProgress.id, "dest-2");
    await reloadBoard(page);

    await column(page, "Backlog")
      .getByText("m1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card m2").check();

    // Multi-drag onto dest-2 in En curso -> inserts [m1, m2] before dest-2
    const m1Loc = column(page, "Backlog").getByText("m1", { exact: true });
    const dest2Loc = column(page, "En curso").getByText("dest-2", { exact: true });
    await dragInto(page, m1Loc, dest2Loc);

    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "dest-1",
      "m1",
      "m2",
      "dest-2",
    ]);

    // Selection is preserved after move -> chain "Mover a…" to Hecho
    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await expect(bar).toContainText("2 seleccionada(s)");
    const moveBtn = bar.getByRole("button", { name: "Mover a…" });
    await expect(moveBtn).toBeEnabled();
    await moveBtn.click();
    await page.getByRole("menuitem", { name: "Hecho" }).click();

    await expect(column(page, "Hecho").getByTestId("card-title")).toHaveText(["m1", "m2"]);
    await expect(bar).toContainText("2 seleccionada(s)");

    const after = await getBoard(page);
    const doneCards = after.columns.find((c) => c.id === done.id)!.cards;
    expect(doneCards.every((c) => c.completedAt !== null)).toBe(true);
  });

  test("T19: card-batch-fields — priority and dueDate set and clear persist and keep selection", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const c1 = await createCard(page, backlog.id, "f1");
    const c2 = await createCard(page, backlog.id, "f2");
    await reloadBoard(page);

    await column(page, "Backlog")
      .getByText("f1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card f2").check();

    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await bar.getByRole("button", { name: "Prioridad" }).click();
    await page.getByRole("menuitem", { name: "Alta" }).click();
    await expect(bar).toContainText("2 seleccionada(s)");

    await bar.getByRole("button", { name: "Fecha límite" }).click();
    await page.getByLabel("Fecha límite").fill("2027-03-15");
    await expect(bar).toContainText("2 seleccionada(s)");

    await reloadBoard(page);
    const mid = await getBoard(page);
    const midCards = mid.columns
      .flatMap((c) => c.cards)
      .filter((c) => c.id === c1.id || c.id === c2.id) as Array<
      ApiCard & { priority?: string | null; dueDate?: string | null }
    >;
    expect(midCards.every((c) => c.priority === "high" && c.dueDate?.startsWith("2027-03-15"))).toBe(
      true
    );

    // Clear priority and dueDate
    await column(page, "Backlog")
      .getByText("f1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card f2").check();

    await bar.getByRole("button", { name: "Prioridad" }).click();
    await page.getByRole("menuitem", { name: "Sin prioridad" }).click();
    await bar.getByRole("button", { name: "Fecha límite" }).click();
    await page.getByRole("button", { name: "Quitar fecha" }).click();

    await reloadBoard(page);
    const end = await getBoard(page);
    const endCards = end.columns
      .flatMap((c) => c.cards)
      .filter((c) => c.id === c1.id || c.id === c2.id) as Array<
      ApiCard & { priority?: string | null; dueDate?: string | null }
    >;
    expect(endCards.every((c) => c.priority === null && c.dueDate === null)).toBe(true);
  });

  test("T20: card-batch-tags-and-filter — tri-state tags and active filter pruning", async ({
    page,
  }) => {
    const t1Res = await page.request.post("/api/tags", { data: { name: "alfa" } });
    const t1 = (await t1Res.json()) as { id: string };
    const t2Res = await page.request.post("/api/tags", { data: { name: "beta" } });
    const t2 = (await t2Res.json()) as { id: string };

    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const c1 = await createCard(page, backlog.id, "tg-1");
    const c2 = await createCard(page, backlog.id, "tg-2");
    await page.request.patch(`/api/cards/${c1.id}`, { data: { tagIds: [t1.id, t2.id] } });
    await page.request.patch(`/api/cards/${c2.id}`, { data: { tagIds: [t1.id] } });
    await reloadBoard(page);

    // Filter by tag alfa
    await page.getByRole("button", { name: /^Tags/ }).click();
    await page.getByRole("menuitemcheckbox", { name: "Filtrar por tag alfa" }).click();
    await page.keyboard.press("Escape");

    await column(page, "Backlog")
      .getByText("tg-1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card tg-2").check();

    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await bar.getByRole("button", { name: "Tags" }).click();

    // beta is partial ("some") -> click adds beta to both
    const betaBtn = page.locator("button[data-tag-state]", { hasText: "beta" });
    await expect(betaBtn).toHaveAttribute("data-tag-state", "some");
    await betaBtn.click();
    await expect(betaBtn).toHaveAttribute("data-tag-state", "all");

    // alfa is common ("all") -> click removes alfa from both -> filtered out & selection cleared
    const alfaBtn = page.locator("button[data-tag-state]", { hasText: "alfa" });
    await expect(alfaBtn).toHaveAttribute("data-tag-state", "all");
    await alfaBtn.click();

    await expect(column(page, "Backlog").getByText("tg-1")).toHaveCount(0);
    await expect(column(page, "Backlog").getByText("tg-2")).toHaveCount(0);
    await expect(bar).toHaveCount(0);
  });

  test("T21: card-batch-delete-active — batch delete on active cards requires confirmation", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const c1 = await createCard(page, backlog.id, "del-1");
    const c2 = await createCard(page, backlog.id, "del-2");
    await reloadBoard(page);

    await column(page, "Backlog")
      .getByText("del-1", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card del-2").check();

    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await bar.getByRole("button", { name: "Eliminar" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Borrar" }).click();
    await expect(dialog).toHaveCount(0);

    await expect(bar).toHaveCount(0);
    await expect(column(page, "Backlog").getByText("del-1")).toHaveCount(0);
    await expect(column(page, "Backlog").getByText("del-2")).toHaveCount(0);

    const after = await getBoard(page);
    expect(after.columns.flatMap((c) => c.cards).some((c) => c.id === c1.id || c.id === c2.id)).toBe(
      false
    );
    expect(after.archived?.some((c) => c.id === c1.id || c.id === c2.id)).toBe(false);
  });

  test("T22: card-batch-unarchive — selecting archived cards and unarchiving restores them to the active column", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const c1 = await createCard(page, backlog.id, "ua-1");
    const c2 = await createCard(page, backlog.id, "ua-2");
    await page.request.post(`/api/cards/${c1.id}/archive`);
    await page.request.post(`/api/cards/${c2.id}/archive`);

    await page.goto(`/summit?archived=1`);
    const row1 = column(page, "Backlog").locator('[data-archived="true"]', { hasText: "ua-1" });
    await row1.hover();
    await row1.getByLabel("Seleccionar card ua-1").check();
    await column(page, "Backlog").getByLabel("Seleccionar card ua-2").check();

    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await expect(bar).toContainText("2 seleccionada(s)");
    // R15: en la vista de archivadas solo hay acciones de ciclo de vida.
    await expect(bar.getByRole("button", { name: "Mover a…" })).toHaveCount(0);
    await bar.getByRole("button", { name: "Desarchivar" }).click();

    await expect(bar).toHaveCount(0);
    const after = await getBoard(page);
    const backlogCards = after.columns.find((c) => c.id === backlog.id)!.cards;
    expect(backlogCards.map((c) => c.id)).toContain(c1.id);
    expect(backlogCards.map((c) => c.id)).toContain(c2.id);
    expect(after.archived?.some((c) => c.id === c1.id || c.id === c2.id)).toBe(false);
  });

  test("T23: card-batch-move-under-automatic-order — multi-drag under automatic order keeps the automatic display and ignores the drop position", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const inProgress = board.columns.find((c) => c.name === "En curso")!;

    const high = await createCard(page, backlog.id, "ao-high");
    const low = await createCard(page, backlog.id, "ao-low");
    await createCard(page, inProgress.id, "ao-plain");
    await page.request.patch(`/api/cards/${high.id}`, { data: { priority: "high" } });
    await page.request.patch(`/api/cards/${low.id}`, { data: { priority: "low" } });

    const orderSelect = page.getByLabel("Orden de las cards");
    await orderSelect.selectOption("priority");
    await expect(column(page, "Backlog").getByTestId("card-title")).toHaveText([
      "ao-high",
      "ao-low",
    ]);

    await column(page, "Backlog")
      .getByText("ao-high", { exact: true })
      .locator('xpath=ancestor::*[@role="button"][1]')
      .click({ modifiers: [process.platform === "darwin" ? "Meta" : "Control"] });
    await column(page, "Backlog").getByLabel("Seleccionar card ao-low").check();

    // Multi-drag onto ao-plain in En curso: the block changes column, the
    // display stays automatic (high, low, no-priority last) and the selection
    // is kept.
    await dragInto(
      page,
      column(page, "Backlog").getByText("ao-high", { exact: true }),
      column(page, "En curso").getByText("ao-plain", { exact: true })
    );

    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "ao-high",
      "ao-low",
      "ao-plain",
    ]);
    const bar = page.getByRole("region", { name: "Acciones de la selección" });
    await expect(bar).toContainText("2 seleccionada(s)");

    // The drop position is ignored under automatic order: back to Manual the
    // block sits at the end of the target column.
    await orderSelect.selectOption("manual");
    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "ao-plain",
      "ao-high",
      "ao-low",
    ]);
  });

  test("T24: card-drop-below-last — dropping below the last card places it at the end and persists", async ({
    page,
  }) => {
    await openBoard(page);
    const board = await getBoard(page);
    const backlog = board.columns.find((c) => c.name === "Backlog")!;
    const inProgress = board.columns.find((c) => c.name === "En curso")!;

    await createCard(page, backlog.id, "dl-b1");
    await createCard(page, inProgress.id, "dl-e1");
    await createCard(page, inProgress.id, "dl-e2");
    await reloadBoard(page);

    // Cross-column drop below the last card of En curso (over + Card / bottom edge)
    const e2Card = column(page, "En curso").getByText("dl-e2", { exact: true });
    const e2Box = await e2Card.boundingBox();
    if (!e2Box) throw new Error("missing e2 box");
    await drag(page, await center(column(page, "Backlog").getByText("dl-b1", { exact: true })), {
      x: e2Box.x + e2Box.width / 2,
      y: e2Box.y + e2Box.height + 18,
    });
    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "dl-e1",
      "dl-e2",
      "dl-b1",
    ]);

    // Same-column drop of first card below the last card
    const b1Card = column(page, "En curso").getByText("dl-b1", { exact: true });
    const b1Box = await b1Card.boundingBox();
    if (!b1Box) throw new Error("missing b1 box");
    await drag(page, await center(column(page, "En curso").getByText("dl-e1", { exact: true })), {
      x: b1Box.x + b1Box.width / 2,
      y: b1Box.y + b1Box.height + 18,
    });
    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "dl-e2",
      "dl-b1",
      "dl-e1",
    ]);

    await reloadBoard(page);
    await expect(column(page, "En curso").getByTestId("card-title")).toHaveText([
      "dl-e2",
      "dl-b1",
      "dl-e1",
    ]);
  });
});
