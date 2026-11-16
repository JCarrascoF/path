/**
 * docs/ground/spec/doc-tasks.md — T1–T11 (R1–R12, X1–X8).
 *
 * One test per acceptance criterion, 1:1 with the spec.
 */
import { test, expect, type Page } from "../helpers/db-fixture";
import type { APIRequestContext } from "@playwright/test";
import { createProject, createDoc } from "../helpers/api";

const BASE = "http://localhost:3000";

type ApiColumn = { id: string; name: string; isDone: boolean };

async function board(request: APIRequestContext) {
  const res = await request.get(`${BASE}/api/summit/board`);
  return (await res.json()) as { columns: ApiColumn[] };
}

/** Crea una card con el documento como origen y devuelve su id. */
async function createCard(
  request: APIRequestContext,
  data: { columnId: string; title?: string; sourceDocumentId: string }
): Promise<string> {
  const res = await request.post(`${BASE}/api/cards`, { data });
  const card = (await res.json()) as { id: string };
  return card.id;
}

/** Documento con proyecto propio, listo para abrirse por enlace profundo. */
async function setupDoc(request: APIRequestContext, title = "Doc") {
  const project = await createProject(BASE, "P");
  const doc = await createDoc(BASE, project.id, title);
  return { project, doc };
}

async function openDoc(page: Page, docId: string) {
  await page.goto(`${BASE}/ground?doc=${docId}`);
  await expect(page.getByLabel("Tareas del documento")).toBeVisible();
}

const taskList = (page: Page) => page.getByRole("list", { name: "Tareas" });

test.describe("Ground doc tasks — §1 derived list", () => {
  test("T1: list-derivada — a doc with 2 cards shows both with their current column", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    const columns = (await board(request)).columns;
    await createCard(request, {
      columnId: columns[0].id,
      title: "primera tarea",
      sourceDocumentId: doc.id,
    });
    await createCard(request, {
      columnId: columns[1].id,
      title: "segunda tarea",
      sourceDocumentId: doc.id,
    });

    await openDoc(page, doc.id);
    const items = taskList(page).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("primera tarea");
    await expect(items.nth(0)).toContainText(columns[0].name);
    await expect(items.nth(1)).toContainText("segunda tarea");
    await expect(items.nth(1)).toContainText(columns[1].name);
  });

  test("T2: list-archivadas — archived cards go last, dimmed and marked; a done card is normal", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    const columns = (await board(request)).columns;
    const done = columns.find((c) => c.isDone)!;
    await createCard(request, {
      columnId: columns[0].id,
      title: "activa",
      sourceDocumentId: doc.id,
    });
    await createCard(request, {
      columnId: done.id,
      title: "terminada",
      sourceDocumentId: doc.id,
    });
    const archived = await createCard(request, {
      columnId: columns[0].id,
      title: "archivada",
      sourceDocumentId: doc.id,
    });
    await request.post(`${BASE}/api/cards/${archived}/archive`);

    await openDoc(page, doc.id);
    const items = taskList(page).getByRole("listitem");
    await expect(items).toHaveCount(3);
    // La archivada queda al final y marcada (R2).
    await expect(items.last()).toContainText("archivada");
    await expect(items.last()).toHaveAttribute("data-archived", "true");
    // Completada no es lo mismo que archivada: la card en columna final va normal.
    const finishedItem = items.filter({ hasText: "terminada" });
    await expect(finishedItem).not.toHaveAttribute("data-archived", "true");
  });

  test("T3: list-en-el-texto — a card cited with <Task> stays in the list and is marked", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    const columns = (await board(request)).columns;
    const cited = await createCard(request, {
      columnId: columns[0].id,
      title: "citada",
      sourceDocumentId: doc.id,
    });
    await request.put(`${BASE}/api/docs/${doc.id}`, {
      data: { contentMdx: `Antes\n\n<Task cardId="${cited}" />\n\nDespués\n` },
    });

    await openDoc(page, doc.id);
    const item = taskList(page).getByRole("listitem").filter({ hasText: "citada" });
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("en el texto");
  });

  test("T4: list-item-link — clicking an item goes to the card in Summit", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    const columns = (await board(request)).columns;
    const cardId = await createCard(request, {
      columnId: columns[0].id,
      title: "enlazada",
      sourceDocumentId: doc.id,
    });

    await openDoc(page, doc.id);
    await taskList(page).getByRole("link", { name: "enlazada" }).click();
    await expect(page).toHaveURL(new RegExp(`/summit/card/${cardId}$`));
  });

  test("T5: list-vacia — a doc without tasks shows the empty state", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    await openDoc(page, doc.id);
    const panel = page.getByLabel("Tareas del documento");
    await expect(panel).toContainText("Este documento todavía no tiene tareas.");
    await expect(taskList(page)).toHaveCount(0);
  });
});

/** Selecciona todo el contenido del editor sin salir de él. */
async function selectAllInEditor(page: Page) {
  await page.evaluate(() => {
    const editable = document.querySelector<HTMLElement>('[contenteditable="true"]');
    if (!editable) throw new Error("editor not found");
    const range = document.createRange();
    range.selectNodeContents(editable);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
}

test.describe("Ground doc tasks — §2 create from the document", () => {
  test("T6: create-desde-seleccion — the selected text becomes the card title in the first column", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    const columns = (await board(request)).columns;
    await openDoc(page, doc.id);

    const editor = page.getByRole("textbox", { name: "editable markdown" }).first();
    await editor.click();
    await page.keyboard.type("comprar pan");
    await page.waitForTimeout(800);
    await selectAllInEditor(page);

    await page.getByRole("button", { name: "Crear tarea" }).click();

    await expect(taskList(page).getByRole("listitem")).toHaveCount(1);
    const res = await request.get(`${BASE}/api/docs/${doc.id}/tasks`);
    const tasks = (await res.json()) as { title: string; column: { id: string } }[];
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("comprar pan");
    expect(tasks[0].column.id).toBe(columns[0].id);
  });

  test("T7: create-sin-seleccion — without a selection the card is created with an empty title", async ({
    page,
    request,
  }) => {
    const { doc } = await setupDoc(request);
    await openDoc(page, doc.id);

    await page.getByRole("button", { name: "Crear tarea" }).click();

    const item = taskList(page).getByRole("listitem");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("Sin título");

    const res = await request.get(`${BASE}/api/docs/${doc.id}/tasks`);
    const tasks = (await res.json()) as { title: string; archived: boolean }[];
    expect(tasks[0].title).toBe("");
    expect(tasks[0].archived).toBe(false);
  });
});
