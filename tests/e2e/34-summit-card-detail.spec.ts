/**
 * docs/summit/spec/card-detail.md — T1–T12 (R1–R17, X1–X5).
 *
 * One test per acceptance criterion, 1:1 with the spec.
 */
import { test, expect, type Page } from "../helpers/db-fixture";
import { createProject, createDoc, getBaseUrl } from "../helpers/api";

type ApiCard = { id: string; title: string; columnId: string };
type ApiColumn = { id: string; name: string; cards: ApiCard[] };

async function getColumns(page: Page): Promise<ApiColumn[]> {
  const res = await page.request.get(`/api/summit/board`);
  const board = (await res.json()) as { columns: ApiColumn[] };
  return board.columns;
}

async function createCard(page: Page, columnId: string, title: string, extra = {}) {
  const res = await page.request.post(`/api/cards`, {
    data: { columnId, title, ...extra },
  });
  return (await res.json()) as ApiCard;
}

async function seedColumns(page: Page, count: number) {
  for (let i = 0; i < count; i++) {
    await page.request.post(`/api/columns`, { data: { name: `Col${i}` } });
  }
}

/** Abre el tablero y devuelve el id de la primera columna. */
async function openBoard(page: Page): Promise<string> {
  await page.goto(`/summit`);
  await expect(page.getByTestId("summit-canvas")).toBeVisible();
  return (await getColumns(page))[0].id;
}

const panel = (page: Page) => page.getByRole("dialog", { name: "Detalle de la card" });

test.describe("Card detail — §1 panel y ruta", () => {
  test("T1: detail-open — clicking a card opens the panel with its URL", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "abrible");
    await page.reload();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();

    await page.getByText("abrible", { exact: true }).first().click();
    await expect(panel(page)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/summit/card/${card.id}$`));
    // R1: el tablero sigue montado detrás del panel.
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
  });

  test("T2: detail-close — closing the panel returns to /summit keeping scroll", async ({
    page,
  }) => {
    await seedColumns(page, 12);
    const columnId = await openBoard(page);
    await createCard(page, columnId, "cerrable");
    await page.reload();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();

    const canvas = page.getByTestId("summit-canvas");
    await canvas.evaluate((el) => {
      el.scrollLeft = 260;
    });
    await page.getByText("cerrable", { exact: true }).first().dispatchEvent("click");
    await expect(panel(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/summit$/);
    // R2: el scroll del tablero no se pierde.
    expect(await canvas.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });

  test("T3: detail-deeplink — /summit/card/:id loads board with panel", async ({ page }) => {
    const columns = await (async () => {
      await openBoard(page);
      return getColumns(page);
    })();
    const card = await createCard(page, columns[0].id, "enlazable");

    await page.goto(`/summit/card/${card.id}`);
    await expect(panel(page)).toBeVisible();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
  });

  test("T4: detail-not-found — unknown card shows the not-found state", async ({ page }) => {
    await page.goto(`/summit/card/inexistente`);
    await expect(page.getByRole("dialog", { name: "Card no encontrada" })).toBeVisible();
    await page.getByRole("button", { name: "Volver al tablero" }).click();
    await expect(page).toHaveURL(/\/summit$/);
  });
});

test.describe("Card detail — §2 campos", () => {
  test("T5: detail-title — the title is edited in the panel and persists", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "titulo viejo");
    await page.goto(`/summit/card/${card.id}`);

    const title = page.getByLabel("Título de la card");
    await title.fill("titulo nuevo");
    // El guardado va en el `blur`: se espera su respuesta para que una
    // navegación posterior no aborte la petición en vuelo.
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" && /\/api\/cards\/[^/]+$/.test(response.url())
    );
    await title.blur();
    expect((await saved).ok()).toBeTruthy();

    // R5: el tablero muestra el nuevo título tras recargar.
    await page.goto(`/summit`);
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await expect(page.getByText("titulo nuevo", { exact: true }).first()).toBeVisible();
  });

  test("T6: detail-description-autosave — the MDX description saves itself", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "con descripcion");
    await page.goto(`/summit/card/${card.id}`);

    const editor = page.locator(".mdxeditor [contenteditable]").first();
    await editor.click();
    await page.keyboard.type("Cuerpo de la tarjeta");
    await expect(page.getByText("guardado")).toBeVisible();

    await page.reload();
    await expect
      .poll(async () => editor.innerText())
      .toContain("Cuerpo de la tarjeta");
  });

  test("T7: detail-due-priority — due date and priority show in panel and card", async ({
    page,
  }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "con campos");
    await page.goto(`/summit/card/${card.id}`);

    const dueRes = page.waitForResponse(
      (r) => r.url().includes(`/api/cards/${card.id}`) && r.request().method() === "PATCH" && r.ok()
    );
    await page.getByLabel("Fecha límite").fill("2030-06-15");
    await dueRes;
    const prioRes = page.waitForResponse(
      (r) => r.url().includes(`/api/cards/${card.id}`) && r.request().method() === "PATCH" && r.ok()
    );
    await page.getByLabel("Prioridad", { exact: true }).selectOption("high");
    await prioRes;

    // En el panel.
    await expect(page.getByLabel("Fecha límite")).toHaveValue("2030-06-15");
    await expect(page.getByLabel("Prioridad", { exact: true })).toHaveValue("high");
    // Como indicadores en la card del tablero (R11).
    const boardCard = page.getByText("con campos", { exact: true }).first();
    await expect(
      boardCard.locator('xpath=ancestor::*[@role="button"][1]')
    ).toHaveAttribute("data-priority", "high");

    // Quitar ambos (R7, R8).
    const clearDueRes = page.waitForResponse(
      (r) => r.url().includes(`/api/cards/${card.id}`) && r.request().method() === "PATCH" && r.ok()
    );
    await page.getByLabel("Fecha límite").fill("");
    await clearDueRes;
    const clearPrioRes = page.waitForResponse(
      (r) => r.url().includes(`/api/cards/${card.id}`) && r.request().method() === "PATCH" && r.ok()
    );
    await page.getByLabel("Prioridad", { exact: true }).selectOption("");
    await clearPrioRes;
    await expect(page.getByLabel("Fecha límite")).toHaveValue("");
    const res = await page.request.get(`/api/summit/board`);
    const board = (await res.json()) as { columns: ApiColumn[] };
    expect(board.columns[0].cards[0]).toMatchObject({ priority: null, dueDate: null });
  });

  test("T8: detail-due-overdue — a past due date is shown as overdue", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "atrasada");
    await page.request.patch(`/api/cards/${card.id}`, {
      data: { dueDate: "2020-01-01T00:00:00.000Z" },
    });
    await page.reload();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();

    const row = page.getByText("atrasada", { exact: true }).first();
    await expect(
      row.locator('xpath=ancestor::*[@role="button"][1]').locator("[data-overdue='true']")
    ).toHaveCount(1);
  });

  test("T9: detail-tags — add an existing tag, create a new one and remove a chip", async ({
    page,
  }) => {
    await page.request.post(`/api/tags`, { data: { name: "casa" } });
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "con tags");
    await page.goto(`/summit/card/${card.id}`);

    // Todo el selector se limita al panel: el tablero de fondo también muestra
    // los tags del filtro, con nombres accesibles que contienen el del tag.
    const panel = page.getByRole("dialog", { name: "Detalle de la card" });
    const tagsButton = panel.getByRole("button", { name: "tags", exact: true });
    await tagsButton.click();
    await panel.getByPlaceholder("Buscar o crear tag…").fill("casa");
    await panel.getByRole("button", { name: /casa/ }).first().click();
    // El chip se identifica por su botón de quitar (el texto incluye la ×).
    await expect(panel.locator('[aria-label="Quitar tag casa"]')).toHaveCount(1);

    // Crear un tag nuevo desde el selector (R9: nunca silencioso).
    await panel.getByPlaceholder("Buscar o crear tag…").fill("nuevo-tag");
    const addTagRes = page.waitForResponse(
      (r) => r.url().includes(`/api/cards/${card.id}`) && r.request().method() === "PATCH" && r.ok()
    );
    await panel.getByRole("button", { name: /Crear tag 'nuevo-tag'/ }).click();
    await expect(panel.locator('[aria-label="Quitar tag nuevo-tag"]')).toHaveCount(1);
    await addTagRes;

    let res = await page.request.get(`/api/summit/board`);
    let board = (await res.json()) as { columns: ApiColumn[] };
    let tags = (
      board.columns[0].cards.find((c) => c.title === "con tags") as unknown as {
        tags: { name: string }[];
      }
    ).tags.map((t) => t.name);
    expect(tags.sort()).toEqual(["casa", "nuevo-tag"]);

    // Quitar desde el chip (el botón aparece al hover; se fuerza para el click).
    await panel.getByText("casa", { exact: false }).first().hover();
    const removeTagRes = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/cards/${card.id}`) &&
        (r.request().method() === "PATCH" || r.request().method() === "DELETE") &&
        r.ok()
    );
    await panel.locator('[aria-label="Quitar tag casa"]').click({ force: true });
    await expect(panel.locator('[aria-label="Quitar tag casa"]')).toHaveCount(0);
    await removeTagRes;

    await page.reload();
    await expect(panel.locator('[aria-label="Quitar tag nuevo-tag"]')).toHaveCount(1);
    await expect(panel.locator('[aria-label="Quitar tag casa"]')).toHaveCount(0);
  });

  test("T10: detail-source-doc — the source document is fixed once and links to Ground", async ({
    page,
  }) => {
    const project = await createProject(getBaseUrl(), "Producto");
    const doc = await createDoc(getBaseUrl(), project.id, "DocOrigen");
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "sin origen");
    await page.goto(`/summit/card/${card.id}`);

    const select = page.getByLabel("Documento de origen");
    await expect(select).toBeVisible();
    await select.selectOption({ label: "Producto · DocOrigen" });

    // R10: queda fijado, enlaza a Ground y ya no es editable.
    const link = page.getByRole("link", { name: /DocOrigen/ });
    await expect(link).toHaveAttribute("href", `/ground?doc=${doc.id}`);
    await expect(panel(page).getByLabel("Documento de origen")).toHaveCount(0);
  });
});

test.describe("Card detail — §3 comentarios", () => {
  test("T11: comment-crud — create, edit and delete keep ascending order", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "comentada");
    await page.goto(`/summit/card/${card.id}`);

    for (const body of ["primero", "segundo"]) {
      await page.getByLabel("Nuevo comentario").fill(body);
      await page.getByRole("button", { name: "Comentar", exact: true }).click();
      await expect(page.getByText(body, { exact: true })).toBeVisible();
    }

    const items = page.locator('ul[aria-label="Comentarios"] li');
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("primero");

    // Editar el primero.
    await items.first().getByRole("button", { name: "Editar" }).click();
    await page.getByLabel("Editar comentario").fill("primero editado");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(items.first()).toContainText("primero editado");

    // Borrar el segundo, con confirmación (R17).
    await items.last().getByRole("button", { name: "Borrar" }).click();
    const confirm = page.locator('div[role="dialog"]');
    await expect(confirm).toContainText("Borrar comentario");
    await confirm.getByRole("button", { name: "Borrar" }).click();
    await expect(confirm).toHaveCount(0);

    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("primero editado");
  });

  test("T12: comment-empty — an empty comment is not created", async ({ page }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "sin comentarios");
    await page.goto(`/summit/card/${card.id}`);

    const submit = page.getByRole("button", { name: "Comentar", exact: true });
    await expect(submit).toBeDisabled();
    await page.getByLabel("Nuevo comentario").fill("   ");
    await expect(submit).toBeDisabled();

    // La API tampoco lo crea.
    const res = await page.request.post(`/api/cards/${card.id}/comments`, {
      data: { body: "   " },
    });
    expect(res.status()).toBe(400);
    const list = await page.request.get(`/api/cards/${card.id}/comments`);
    expect(await list.json()).toEqual([]);
  });

  test("T13: detail-panel-expand toggles wider panel", async ({ page }) => {
    const boardRes = await page.request.get(`/api/summit/board`);
    const board = (await boardRes.json()) as { columns: { id: string }[] };
    const cardRes = await page.request.post(`/api/cards`, {
      data: { columnId: board.columns[0].id, title: "Expandible" },
    });
    const card = (await cardRes.json()) as { id: string };

    await page.goto(`/summit/card/${card.id}`);
    const dialog = page.getByRole("dialog", { name: "Detalle de la card" });
    await expect(dialog).toHaveClass(/max-w-lg/);

    await page.getByRole("button", { name: "Expandir panel" }).click();
    await expect(dialog).toHaveClass(/max-w-3xl/);

    await page.getByRole("button", { name: "Contraer panel" }).click();
    await expect(dialog).toHaveClass(/max-w-lg/);
  });

  test("T14: detail-delete deletes card with confirmation and returns to board", async ({
    page,
  }) => {
    const columnId = await openBoard(page);
    const card = await createCard(page, columnId, "Para borrar en detalle");

    await page.goto("/summit");
    await page.getByText("Para borrar en detalle").click();
    const panel = page.getByRole("dialog", { name: "Detalle de la card" });
    await expect(panel).toBeVisible();

    await panel.getByRole("button", { name: "Borrar", exact: true }).click();
    const confirm = page.getByRole("dialog").filter({ hasText: "Borrar card" });
    await expect(confirm).toBeVisible();

    // Esc cierra la confirmación sin borrar la card ni cerrar el panel.
    await page.keyboard.press("Escape");
    await expect(confirm).toHaveCount(0);
    await expect(panel).toBeVisible();
    await expect(
      page.getByTestId("summit-canvas").getByText("Para borrar en detalle")
    ).toHaveCount(1);

    await panel.getByRole("button", { name: "Borrar", exact: true }).click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Borrar" }).click();

    await expect(panel).toHaveCount(0);
    await expect(page).toHaveURL(/\/summit$/);
    await expect(page.getByText("Para borrar en detalle")).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("Para borrar en detalle")).toHaveCount(0);
  });
});
