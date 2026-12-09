/**
 * Navigation — E2E tests (spec: docs/product/spec/navigation.md T1–T12, 1:1).
 */
import { test, expect } from "../helpers/db-fixture";
import { createProject, createDoc, getBaseUrl } from "../helpers/api";

/** Opens the app-switcher menu and returns its container. */
async function openAppMenu(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
  return page.getByRole("menu");
}

test.describe("Navigation — §1 first-level routing", () => {
  test("T1: root-render — / renders Haze Overview by default without redirecting", async ({ page }) => {
    const res = await page.goto(`${getBaseUrl()}/`);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Haze");
    await expect(page.getByRole("button", { name: "Nuevo haze" })).toBeVisible();
  });

  test("T2: ground-route — /ground serves Ground header", async ({ page }) => {
    const res = await page.goto(`${getBaseUrl()}/ground`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" }).first()).toHaveText("Ground");
  });

  test("T3: haze-route — /haze serves Haze Overview header and new haze button", async ({ page }) => {
    const res = await page.goto(`${getBaseUrl()}/haze`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("button", { name: "Cambiar de sub-app" })).toHaveText("Haze");
    await expect(page.getByRole("button", { name: "Nuevo haze" })).toBeEnabled();
  });

  test("T4: menu-haze→ground", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze`);
    const menu = await openAppMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Haze" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Ground" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "Ground" }).click();
    await expect(page).toHaveURL(/\/ground$/);
  });

  test("T5: menu-ground→haze", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/ground`);
    const menu = await openAppMenu(page);
    await expect(menu.getByRole("menuitem", { name: "Haze" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Ground" })).toBeVisible();
    await menu.getByRole("menuitem", { name: "Haze" }).click();
    await expect(page).toHaveURL(/\/haze$/);
  });

  test("T6: menu-summit", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/haze`);
    const menu = await openAppMenu(page);
    await menu.getByRole("menuitem", { name: "Summit" }).click();
    await expect(page).toHaveURL(/\/summit$/);
  });

});

test.describe("Navigation — §3 deep links", () => {
  test("T7: deeplink-ground-doc", async ({ page }) => {
    const alpha = await createProject(getBaseUrl(), "Alfa");
    const beta = await createProject(getBaseUrl(), "Beta");
    const docAlpha = await createDoc(getBaseUrl(), alpha.id, "DocAlfa");
    const docBeta = await createDoc(getBaseUrl(), beta.id, "DocBeta");

    // R7: abre el documento y cambia al proyecto al que pertenece.
    await page.goto(`${getBaseUrl()}/ground?doc=${docBeta.id}`);
    await expect(page.locator("aside button[title='DocBeta']")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`doc=${docBeta.id}`));

    // R7: la URL se sincroniza con el documento que se abre después.
    await page.locator("aside nav").getByRole("button", { name: "Alfa", exact: true }).click();
    await page.locator("aside button[title='DocAlfa']").click();
    await expect(page).toHaveURL(new RegExp(`doc=${docAlpha.id}`));

    // R7: id inexistente → sin documento seleccionado y sin error.
    await page.goto(`${getBaseUrl()}/ground?doc=inexistente`);
    await expect(page.getByTestId("ground-home")).toBeVisible();
    // Sin error visible en la app (el overlay de Next en dev vive fuera de main).
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  });

  test("T8: deeplink-summit-card", async ({ page }) => {
    const project = await createProject(getBaseUrl(), "Origen");
    const doc = await createDoc(getBaseUrl(), project.id, "DocOrigen");
    const boardRes = await page.request.get(`${getBaseUrl()}/api/summit/board`);
    const board = (await boardRes.json()) as {
      columns: { id: string; cards: { id: string }[] }[];
    };
    const cardRes = await page.request.post(`${getBaseUrl()}/api/cards`, {
      data: { columnId: board.columns[0].id, title: "CardEnlace", sourceDocumentId: doc.id },
    });
    const card = (await cardRes.json()) as { id: string };

    // R8: tablero montado + panel abierto, igual que al hacer click en la card.
    await page.goto(`${getBaseUrl()}/summit/card/${card.id}`);
    await expect(page.getByRole("dialog", { name: "Detalle de la card" })).toBeVisible();
    await expect(page.getByTestId("summit-canvas")).toBeVisible();

    // R7: el panel enlaza al documento real de Ground (misma pestaña).
    const link = page.getByRole("link", { name: /DocOrigen/ });
    await expect(link).toHaveAttribute("href", `/ground?doc=${doc.id}`);
  });

  test("T9: command-palette-search finds Summit card and navigates", async ({ page }) => {
    const boardRes = await page.request.get(`${getBaseUrl()}/api/summit/board`);
    const board = (await boardRes.json()) as { columns: { id: string }[] };
    const cardRes = await page.request.post(`${getBaseUrl()}/api/cards`, {
      data: { columnId: board.columns[0].id, title: "CmdPaletteCard" },
    });
    const card = (await cardRes.json()) as { id: string };

    await page.goto(`${getBaseUrl()}/ground`);
    await page.keyboard.press("Control+k");
    const input = page.getByPlaceholder(/Buscar documentos, hazes, cards/i);
    await expect(input).toBeFocused();
    await input.fill("CmdPaletteCard");

    await page.getByRole("option", { name: /CmdPaletteCard/ }).click();
    await expect(page).toHaveURL(new RegExp(`/summit/card/${card.id}`));
  });

  test("T10: command-palette-actions switches sub-app and closes on Esc", async ({ page }) => {
    await page.goto(`${getBaseUrl()}/ground`);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: /Buscar documentos/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByPlaceholder(/Buscar documentos, hazes, cards/i)).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.keyboard.press("Control+k");
    await page.getByRole("option", { name: "Haze", exact: true }).click();
    await expect(page).toHaveURL(/\/haze$/);

    // Numeric shortcuts 1/2/3 when palette input is empty
    await page.keyboard.press("Control+k");
    await expect(dialog.getByPlaceholder(/Buscar documentos, hazes, cards/i)).toBeFocused();
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\/summit$/);
  });

  test("T11: command-palette-haze-content-search finds Haze by URL in body/markdown link and navigates", async ({
    page,
  }) => {
    const bodyOnlyRes = await page.request.post(`${getBaseUrl()}/api/hazes`, {
      data: {
        contentMdx:
          "Reels de referencia\n[Perfil](https://www.instagram.com/paraniiko/reels/)",
      },
    });
    const bodyOnly = (await bodyOnlyRes.json()) as { id: string };
    const titleMatchRes = await page.request.post(`${getBaseUrl()}/api/hazes`, {
      data: {
        contentMdx: "Parani reels\ncuerpo sin enlaces",
      },
    });
    await titleMatchRes.json();

    await page.goto(`${getBaseUrl()}/ground`);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: /Buscar documentos/i });
    const input = dialog.getByPlaceholder(/Buscar documentos, hazes, cards/i);
    await expect(input).toBeFocused();

    await input.fill("parani");
    const options = dialog.getByRole("option");
    const titleOption = dialog.getByRole("option", { name: /Parani reels/ });
    const bodyOption = dialog.getByRole("option", { name: /Reels de referencia/ });
    await expect(titleOption).toBeVisible();
    await expect(bodyOption).toBeVisible();
    await expect(bodyOption).toContainText(/paraniiko/);
    // Ranking: title match sorts before body-only match (R12)
    const optionTexts = await options.allTextContents();
    expect(optionTexts.findIndex((t) => t.includes("Parani reels"))).toBeLessThan(
      optionTexts.findIndex((t) => t.includes("Reels de referencia"))
    );

    await bodyOption.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/haze/capture\\?haze=${bodyOnly.id}$`));
  });

  test("T12: direct-subapp-shortcuts — 1/2/3 rotate between sub-apps outside text inputs and dialogs", async ({
    page,
  }) => {
    const project = await createProject(getBaseUrl(), "NavShortcutProj");
    const doc = await createDoc(getBaseUrl(), project.id, "NavShortcutDoc");

    // In /ground with a doc open, focus outside editor: pressing 3 goes to /summit
    await page.goto(`${getBaseUrl()}/ground?doc=${doc.id}`);
    const editor = page.locator('[contenteditable="true"]').first();
    await expect(editor).toBeVisible();
    await page.locator("header").click();
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\/summit$/);

    // In /summit without active input: pressing 1 goes to /haze
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await page.keyboard.press("1");
    await expect(page).toHaveURL(/\/haze$/);

    // In /haze: pressing 2 goes to /ground
    await expect(page.getByRole("button", { name: "Nuevo haze" })).toBeVisible();
    await page.keyboard.press("2");
    await expect(page).toHaveURL(/\/ground$/);

    // In /haze/capture with focus outside the editor: pressing 3 goes to /summit
    const hazeRes = await page.request.post(`${getBaseUrl()}/api/hazes`, {
      data: { contentMdx: "NavShortcutHaze\ncuerpo" },
    });
    const haze = (await hazeRes.json()) as { id: string };
    await page.goto(`${getBaseUrl()}/haze/capture?haze=${haze.id}`);
    await page.locator("header").click();
    await page.keyboard.press("3");
    await expect(page).toHaveURL(/\/summit$/);

    // Inside Ground MDX editor: pressing 1 types into editor and does NOT navigate
    await page.goto(`${getBaseUrl()}/ground?doc=${doc.id}`);
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.press("1");
    await expect(page).toHaveURL(new RegExp(`/ground\\?doc=${doc.id}$`));
    await expect(editor).toContainText("1");

    // Inside a text input (Summit search): pressing 2 types into input and does NOT navigate
    await page.goto(`${getBaseUrl()}/summit`);
    const searchInput = page.getByPlaceholder(/Buscar en título y descripción/i);
    await searchInput.click();
    await page.keyboard.press("2");
    await expect(page).toHaveURL(/\/summit$/);
    await expect(searchInput).toHaveValue("2");

    // With a Dialog open (Settings): pressing 1 does NOT navigate
    await page.keyboard.press("Escape");
    const menu = await openAppMenu(page);
    await menu.getByRole("menuitem", { name: "Ajustes" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").click();
    await page.keyboard.press("1");
    await expect(page).toHaveURL(/\/summit$/);
  });
});
