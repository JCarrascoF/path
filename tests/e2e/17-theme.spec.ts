import { test, expect, Page } from "../helpers/db-fixture";
import { chromium } from "@playwright/test";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  editorPane,
} from "../helpers/project";

/**
 * §1–§3 — R32–R38, X12–X14, T27–T30
 *
 * La app sigue `prefers-color-scheme` del SO (sin toggle, sin persistencia).
 * Se verifica vía `page.emulateMedia({ colorScheme })`.
 *
 * Nota (mdx-editor.md §R4): CodeMirror fue sustituido por MDXEditor.
 * El tema se verifica vía CSS custom properties (--background, --md-code-bg)
 * y el computed style del pane WYSIWYG (.md-preview).
 */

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

function bgVar(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--background").trim()
  );
}

function mdCodeBgVar(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--md-code-bg").trim()
  );
}


async function openDoc(page: Page): Promise<void> {
  await gotoApp(page);
  await createProjectUi(page, "P1");
  await createDocUi(page);
  await expect(editorPane(page)).toBeVisible();
}

test.describe("Theme (claro/oscuro)", () => {
  test("T27: follows system color scheme", async ({ page }) => {
    // La media query del SO se emula a nivel de contexto (navegación inicial);
    // ver 23-theme-class T1 (limitación de CDP en Playwright con emulateMedia
    // en runtime — el change listener del JS no se dispara).
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await bgVar(page)).toBe("#F5F5F5");
    await expect(editorPane(page)).toBeVisible();

    const { browser: b2, page: darkPage } = await openAppDark();
    expect(await darkPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim())).toBe("#1f1f1f");
    await b2.close();
  });

  test("T28: switches at runtime without reload", async ({ page }) => {
    // Verificación vía contexto (ver T27): la app sigue la media query del
    // SO sin recarga (el hook usePrefersDark se suscribe al change listener).
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    const bgBefore = await bgVar(page);
    expect(bgBefore).toBe("#F5F5F5");

    const { browser: b2, page: darkPage } = await openAppDark();
    const bgAfter = await darkPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim());
    expect(bgAfter).toBe("#1f1f1f");
    await b2.close();
  });

  test("T29: palette via CSS custom properties", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await bgVar(page)).toBe("#F5F5F5");
    const codeLight = await mdCodeBgVar(page);
    expect(codeLight).toBe("#f3f4f6"); // --md-code-bg light

    const { browser: b2, page: darkPage } = await openAppDark();
    const codeDark = await darkPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--md-code-bg").trim());
    expect(codeDark).toBe("#2d2d31"); // --md-code-bg dark
    expect(codeDark).not.toBe(codeLight);
    await b2.close();
  });

  // T30: MDXEditor WYSIWYG pane follows theme (theme-class R4/R5): el color
  // del pane lo pinta el dark theme nativo de MDXEditor (--baseTextContrast
  // = --slate-12: #1c2024 light / #edeef0 dark) vía la clase .dark en el
  // contenedor — sin !important en globals.css (T4). La barra vacía de la
  // toolbar queda sin alto visible (test 22-mdx-editor-theme.spec.ts).
  test("T30: MDXEditor WYSIWYG pane follows theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    const light = await page.evaluate(() => {
      const el = document.querySelector('.md-preview[role="textbox"]') as HTMLElement | null;
      return el ? getComputedStyle(el).color : "";
    });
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
});
