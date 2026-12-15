/**
 * docs/summit/spec/filtering.md — T1–T8 (R1–R15, X1–X5).
 *
 * One test per acceptance criterion, 1:1 with the spec.
 */
import { test, expect, type Page } from "../helpers/db-fixture";

type ApiTag = { id: string; name: string };
type ApiCard = { id: string; title: string; priority: string | null; columnId: string };
type ApiColumn = { id: string; name: string; cards: ApiCard[] };

async function getColumns(page: Page): Promise<ApiColumn[]> {
  const res = await page.request.get(`/api/summit/board`);
  const board = (await res.json()) as { columns: ApiColumn[] };
  return board.columns;
}

async function createCard(
  page: Page,
  columnId: string,
  title: string,
  data: Record<string, unknown> = {}
) {
  const res = await page.request.post(`/api/cards`, {
    data: { columnId, title, ...data },
  });
  return (await res.json()) as ApiCard;
}

async function createTag(page: Page, name: string): Promise<ApiTag> {
  const res = await page.request.post(`/api/tags`, { data: { name } });
  return (await res.json()) as ApiTag;
}

async function patchCard(page: Page, id: string, data: Record<string, unknown>) {
  await page.request.patch(`/api/cards/${id}`, { data });
}

function column(page: Page, name: string) {
  return page.locator(`section[aria-label="${name}"]`);
}

/** Títulos visibles en las columnas del tablero, en orden de columna. */
async function visibleTitles(page: Page): Promise<string[]> {
  return page.locator('[data-testid="summit-canvas"] section [data-testid="card-title"]').allInnerTexts();
}

async function openBoard(page: Page, query = ""): Promise<void> {
  await page.goto(`/summit${query}`);
  await expect(page.getByTestId("summit-canvas")).toBeVisible();
}

test.describe("Summit filtering — §1 ad-hoc filters", () => {
  test("T1: filter-text — only cards containing the text in title or description remain", async ({
    page,
  }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    const inTitle = await createCard(page, backlog.id, "Comprar casa");
    const inBody = await createCard(page, backlog.id, "Otra cosa");
    await patchCard(page, inBody.id, { descriptionMdx: "hablar de la Casa" });
    await createCard(page, backlog.id, "Sin relación");

    await openBoard(page, "?text=CASA");
    expect(await visibleTitles(page)).toEqual(["Comprar casa", "Otra cosa"]);
    expect((await visibleTitles(page)).length).toBe(2);
    expect(inTitle.title).toBe("Comprar casa");
  });

  test("T2: filter-tags-and — two selected tags keep only cards having both", async ({ page }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    const uno = await createTag(page, "uno");
    const dos = await createTag(page, "dos");

    const both = await createCard(page, backlog.id, "ambos");
    await patchCard(page, both.id, { tagIds: [uno.id, dos.id] });
    const onlyOne = await createCard(page, backlog.id, "uno solo");
    await patchCard(page, onlyOne.id, { tagIds: [uno.id] });
    await createCard(page, backlog.id, "sin tags");

    await openBoard(page, `?tags=${uno.id},${dos.id}`);
    expect(await visibleTitles(page)).toEqual(["ambos"]);
  });

  test("T3: filter-url — the filter lives in the URL and survives a reload", async ({ page }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "filtrable");
    await createCard(page, backlog.id, "descartable");

    await openBoard(page);
    await page.getByLabel("Filtrar por texto").fill("filtrable");
    await expect(page).toHaveURL(/text=filtrable/);
    await expect(column(page, "Backlog").getByText("descartable")).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await expect(column(page, "Backlog").getByText("filtrable")).toBeVisible();
    await expect(column(page, "Backlog").getByText("descartable")).toHaveCount(0);
  });

  test("T4: filter-empty — no matches shows an explicit empty state that clears filters", async ({
    page,
  }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "algo");

    await openBoard(page, "?text=inexistente");
    const empty = page.getByTestId("summit-filters-empty");
    await expect(empty).toBeVisible();

    await page.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(empty).toHaveCount(0);
    await expect(page).toHaveURL(/\/summit$/);
    await expect(column(page, "Backlog").getByText("algo")).toBeVisible();
  });
});

test.describe("Summit filtering — §2 saved views", () => {
  test("T5: view-save-apply — saving a view with filter and order reproduces it", async ({
    page,
  }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    for (const [title, priority] of [
      ["alta", "high"],
      ["baja", "low"],
      ["media", "medium"],
    ] as const) {
      await patchCard(page, (await createCard(page, backlog.id, title)).id, { priority });
    }

    await openBoard(page, "?text=a&order=priority");
    await page.getByRole("button", { name: "Vistas" }).click();
    await page.getByPlaceholder("Nombre de la vista").fill("Prioritarias");
    await page.getByRole("button", { name: "Guardar vista" }).click();
    await expect(page.getByRole("button", { name: "Prioritarias", exact: true })).toBeVisible();

    await page.goto(`/summit`);
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await page.getByRole("button", { name: "Vistas" }).click();
    await page.getByRole("button", { name: "Prioritarias", exact: true }).click();

    await expect(page).toHaveURL(/text=a/);
    await expect(page).toHaveURL(/order=priority/);
    // El orden lo aplica el servidor: se espera al tablero ya reordenado.
    await expect.poll(() => visibleTitles(page)).toEqual(["alta", "media", "baja"]);
  });

  test("T6: view-delete — deleting a view removes it from the selector and it stays gone", async ({
    page,
  }) => {
    await openBoard(page);
    await page.getByRole("button", { name: "Vistas" }).click();
    await page.getByPlaceholder("Nombre de la vista").fill("Temporal");
    await page.getByRole("button", { name: "Guardar vista" }).click();
    await expect(page.getByRole("button", { name: "Temporal", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Borrar vista Temporal" }).click();
    await page.getByRole("dialog", { name: "Borrar vista guardada" }).getByRole("button", { name: "Borrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Temporal", exact: true })).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await page.getByRole("button", { name: "Vistas" }).click();
    await expect(page.getByRole("button", { name: "Temporal", exact: true })).toHaveCount(0);
  });
});

test.describe("Summit filtering — §3 explicit order", () => {
  test("T7: order-priority — priority order is high → medium → low and drag within the column is disabled", async ({
    page,
  }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    for (const [title, priority] of [
      ["baja", "low"],
      ["alta", "high"],
      ["media", "medium"],
    ] as const) {
      await patchCard(page, (await createCard(page, backlog.id, title)).id, { priority });
    }

    await openBoard(page, "?order=priority");
    await expect.poll(() => visibleTitles(page)).toEqual(["alta", "media", "baja"]);

    // Arrastrar la última sobre la primera no cambia el orden (R14).
    const last = column(page, "Backlog").getByText("baja", { exact: true });
    const first = column(page, "Backlog").getByText("alta", { exact: true });
    const from = await last.boundingBox();
    const to = await first.boundingBox();
    if (!from || !to) throw new Error("cards not visible");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();

    await expect.poll(() => visibleTitles(page)).toEqual(["alta", "media", "baja"]);
  });

  test("T8: order-back-to-manual — returning to Manual restores the previous manual order", async ({
    page,
  }) => {
    const backlog = (await getColumns(page)).find((c) => c.name === "Backlog")!;
    await createCard(page, backlog.id, "primera");
    await createCard(page, backlog.id, "segunda");
    await createCard(page, backlog.id, "tercera");
    await patchCard(page, (await createCard(page, backlog.id, "cuarta")).id, {
      dueDate: "2026-01-01",
    });

    await openBoard(page);
    await expect.poll(() => visibleTitles(page)).toEqual([
      "primera",
      "segunda",
      "tercera",
      "cuarta",
    ]);

    await page.getByLabel("Orden de las cards").selectOption("dueDate");
    await expect(page).toHaveURL(/order=dueDate/);
    // El orden lo aplica el servidor: se espera al tablero recargado.
    await expect
      .poll(() => visibleTitles(page))
      .toEqual(["cuarta", "primera", "segunda", "tercera"]);

    await page.getByLabel("Orden de las cards").selectOption("manual");
    await expect(page).not.toHaveURL(/order=/);
    await expect
      .poll(() => visibleTitles(page))
      .toEqual(["primera", "segunda", "tercera", "cuarta"]);
  });

  test("T9: filter-popovers for tags and saved views", async ({ page }) => {
    const tagRes = await page.request.post("/api/tags", { data: { name: "urgent" } });
    const tag = (await tagRes.json()) as { id: string };
    const boardRes = await page.request.get("/api/summit/board");
    const board = (await boardRes.json()) as { columns: { id: string }[] };
    await page.request.post("/api/cards", {
      data: { columnId: board.columns[0].id, title: "ConTag", tagIds: [tag.id] },
    });
    await page.request.post("/api/cards", {
      data: { columnId: board.columns[0].id, title: "SinTag" },
    });

    await page.goto("/summit");
    await page.getByRole("button", { name: /^Tags/ }).click();
    await page.getByRole("menuitemcheckbox", { name: "Filtrar por tag urgent" }).click();
    await expect(page.getByText("ConTag")).toBeVisible();
    await expect(page.getByText("SinTag")).toHaveCount(0);

    await page.getByRole("button", { name: "Vistas" }).click();
    await page.getByPlaceholder("Nombre de la vista").fill("Urgentes");
    await page.getByRole("button", { name: "Guardar vista" }).click();
    await expect(page.getByRole("button", { name: "Urgentes", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Limpiar", exact: true }).click();
    await expect(page.getByText("SinTag")).toBeVisible();
  });
});
