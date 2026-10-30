/**
 * T30 (theme.md) + spec theme-class — MDXEditor pane WYSIWYG sigue el tema
 * vía su dark theme nativo (--baseTextContrast = --slate-12: #1c2024 light /
 * #edeef0 dark) activado por la clase .dark en el contenedor del editor.
 * Sin !important en globals.css (spec theme-class T4).
 * La toolbar vacía (`toolbarContents: () => <></>`) no pinta barra visible.
 */
import { test, expect, Page } from "../helpers/db-fixture";
import { chromium } from "@playwright/test";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  editorPane,
} from "../helpers/project";

function editorColor(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.md-preview[role="textbox"]') as HTMLElement | null;
    return el ? getComputedStyle(el).color : "";
  });
}

/** Abre la app en un contexto con `colorScheme: dark` a nivel de contexto.
 *  (Emulation.setEmulatedMedia via page.emulateMedia no aplica el cambio en
 *  runtime — limitación de CDP en Playwright; ver theme-class T1.) */
async function openAppDark() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("http://localhost:3000");
  await page.waitForSelector("main");
  return { browser, page };
}

async function openDoc(page: Page): Promise<void> {
  await gotoApp(page);
  await createProjectUi(page, "P1");
  await createDocUi(page);
  await expect(editorPane(page)).toBeVisible();
}

test.describe("MDXEditor theme + toolbar (T30)", () => {
  test("T30: MDXEditor WYSIWYG pane follows theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    const light = await editorColor(page);
    expect(light).toBe("rgb(28, 32, 36)"); // MDXEditor slate-12 light (#1c2024)

    const { browser: b2, page: darkPage } = await openAppDark();
    await darkPage.evaluate((n: string) => { (window as any).prompt = () => n; }, "P1");
    await darkPage.getByRole("button", { name: "+ Proyecto" }).click();
    await darkPage.getByRole("button", { name: "+ Nuevo documento" }).first().click();
    await expect(darkPage.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    const dark = await darkPage.evaluate(() => {
      const el = document.querySelector('.md-preview[role="textbox"]') as HTMLElement | null;
      return el ? getComputedStyle(el).color : "";
    });
    expect(dark).toBe("rgb(237, 238, 240)"); // MDXEditor slate-12 dark (#edeef0)
    expect(dark).not.toBe(light);
    await b2.close();
  });

  test("headings render with heading typography", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const pane = editorPane(page);
    await pane.click();
    await page.keyboard.type("# Título");
    const h1 = pane.locator("h1").first();
    await expect(h1).toBeVisible();
    await expect(h1).toContainText("Título");

    const styles = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { fontSize: cs.fontSize, fontWeight: cs.fontWeight };
    });
    // .md-preview h1 { font-size: 1.6em; font-weight: 600 }
    expect(styles.fontSize).toBe("25.6px");
    expect(styles.fontWeight).toBe("600");
  });

  test("empty toolbar is visually hidden", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);

    const toolbar = page.locator(".mdxeditor-toolbar").first();
    await expect(toolbar).toBeAttached();
    const box = await toolbar.boundingBox();
    expect(box).not.toBeNull();
    const styles = await toolbar.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { padding: cs.padding, overflow: cs.overflow };
    });
    // Contenido vacío + padding 0 → el elemento sigue ocupando el alto
    // de su contenido (1px de borde + alto intrínseco del flex vacía),
    // pero con overflow:hidden NO hay nada visible: la caja pintada se
    // recorta. Verificamos padding 0 + overflow hidden (el estado que
    // quita la "barra blanca" del screenshot).
    expect(styles.padding).toBe("0px");
    expect(styles.overflow).toBe("hidden");
  });
});
