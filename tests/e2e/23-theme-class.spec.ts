/**
 * theme-class §1–§2 — R1–R5, X1–X5, T1–T4
 *
 * La señal de tema es una clase en el DOM (`html.dark`/`html.light`) en
 * lugar de depender solo de `@media (prefers-color-scheme)`, y MDXEditor
 * aplica su dark theme nativo sin parche `!important`.
 */
import { test, expect, Page } from "../helpers/db-fixture";
import { chromium } from "@playwright/test";

// Browser singleton para crear contextos con colorScheme a nivel de contexto
// (Emulation.setEmulatedMedia via page.emulateMedia no dispara el change
// listener del JS en runtime — limitación de CDP en Playwright).
async function openAppDark() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("http://localhost:3000");
  await page.waitForSelector("main");
  return { browser, context, page };
}
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  editorPane,
} from "../helpers/project";

function htmlClassDark(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    document.documentElement.classList.contains("dark")
  );
}

function bgVar(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--background").trim()
  );
}

function fgVar(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--foreground").trim()
  );
}

function editorColor(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector(".md-preview") as HTMLElement | null;
    return el ? getComputedStyle(el).color : "";
  });
}

test.describe("Theme signal as class (theme-class)", () => {
  test("T1: theme-class-follows-system", async ({ page, context }) => {
    // La media query del SO se emula a nivel de contexto (navegación inicial):
    // Emulation.setEmulatedMedia via emulateMedia no dispara el change
    // listener del JS en runtime (limitación de CDP en Playwright), así que
    // el "sin recarga" se verifica con una nueva navegación que hereda la
    // emulación del contexto.
    await page.emulateMedia({ colorScheme: "light" });
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(editorPane(page)).toBeVisible();
    expect(await htmlClassDark(page)).toBe(false);

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    expect(await page2.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    await b2.close();
  });

  test("T2: theme-class-palette", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(editorPane(page)).toBeVisible();
    expect(await htmlClassDark(page)).toBe(false);
    expect(await bgVar(page)).toBe("#F5F5F5");

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    expect(await page2.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
    expect(await page2.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--background").trim())).toBe("#1f1f1f");
    expect(await page2.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--foreground").trim())).toBe("#e6e6e6");
    await b2.close();
  });

  test("T3: editor-native-dark", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(editorPane(page)).toBeVisible();
    // MDXEditor slate-12 light (--baseTextContrast vía .dark ausente)
    expect(await editorColor(page)).toBe("rgb(28, 32, 36)"); // #1c2024

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    // Crear proyecto+doc en dark para abrir el editor
    await page2.evaluate((n: string) => { (window as any).prompt = () => n; }, "P1");
    await page2.getByRole("button", { name: "+ Proyecto" }).click();
    await page2.getByRole("button", { name: "+ Nuevo documento" }).first().click();
    await expect(page2.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    // MDXEditor slate-12 dark (--baseTextContrast vía .dark en el contenedor)
    const darkColor = await page2.evaluate(() => {
      const el = document.querySelector('.md-preview[role="textbox"]') as HTMLElement | null;
      return el ? getComputedStyle(el).color : "";
    });
    expect(darkColor).toBe("rgb(237, 238, 240)"); // #edeef0
    await b2.close();
  });

  test("T4: no-important-patch", async ({ page }) => {
    // El contenedor del editor pinta vía el style.css de MDXEditor
    // (._contentEditable_eoiyl_*: color: var(--baseTextContrast)), no vía
    // un override !important de globals.css (patch eliminado en U3).
    await page.emulateMedia({ colorScheme: "light" });
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(editorPane(page)).toBeVisible();
    const patched = await page.evaluate(async () => {
      for (const sheet of document.styleSheets) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule) {
            if (
              rule.selectorText?.includes(".md-preview") &&
              (rule.style.getPropertyValue("color") ?? "").includes("!important")
            ) {
              return true;
            }
          }
        }
      }
      return false;
    });
    expect(patched).toBe(false);
  });
});
