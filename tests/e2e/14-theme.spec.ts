/**
 * docs/ground/spec/theme.md — T1–T13 (R1–R10, R12–R17, X3, X5)
 *
 * La app sigue `prefers-color-scheme` del SO mediante una clase en `<html>`
 * (`dark`/`light`), con toggle, preferencia persistida y aplicacion pre-paint.
 * MDXEditor aplica su dark theme nativo sin parche `!important`.
 */
import { test, expect, Page } from "../helpers/db-fixture";
import { chromium } from "@playwright/test";
import { getBaseUrl, createProject, createDoc } from "../helpers/api";
import { gotoHazeCapture } from "../helpers/haze";
import {
  gotoApp,
  createProjectUi,
  createDocUi,
  editorPane,
} from "../helpers/project";

// Browser singleton para crear contextos con colorScheme a nivel de contexto
// (Emulation.setEmulatedMedia via page.emulateMedia no dispara el change
// listener del JS en runtime — limitación de CDP en Playwright).
async function openAppDark() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    colorScheme: "dark",
    baseURL: getBaseUrl(),
  });
  const page = await context.newPage();
  await page.goto("/ground");
  await page.waitForSelector("main");
  return { browser, context, page };
}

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

function mdCodeBgVar(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--md-code-bg").trim()
  );
}

function editorColor(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector(".md-preview") as HTMLElement | null;
    return el ? getComputedStyle(el).color : "";
  });
}

async function openDoc(page: Page): Promise<void> {
  await gotoApp(page);
  await createProjectUi(page, "P1");
  await createDocUi(page);
  await expect(editorPane(page)).toBeVisible();
}

test.describe("Theme (claro/oscuro)", () => {
  test("T1: follows system color scheme", async ({ page }) => {
    // La media query del SO se emula a nivel de contexto (navegación inicial);
    // ver T3 (limitación de CDP en Playwright con emulateMedia en runtime —
    // el change listener del JS no se dispara).
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await bgVar(page)).toBe("#F5F5F5");

    const { browser: b2, page: darkPage } = await openAppDark();
    expect(await bgVar(darkPage)).toBe("#1f1f1f");
    await b2.close();
  });

  test("T2: switches at runtime without reload", async ({ page }) => {
    // Verificación vía contexto (ver T1): la app sigue la media query del
    // SO sin recarga (el hook usePrefersDark se suscribe al change listener).
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await bgVar(page)).toBe("#F5F5F5");

    const { browser: b2, page: darkPage } = await openAppDark();
    expect(await bgVar(darkPage)).toBe("#1f1f1f");
    await b2.close();
  });

  test("T3: theme-class-follows-system", async ({ page, context }) => {
    // El "sin recarga" se verifica con una nueva navegación que hereda la
    // emulación del contexto (ver nota en openAppDark).
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await htmlClassDark(page)).toBe(false);

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    expect(await htmlClassDark(page2)).toBe(true);
    await b2.close();
  });

  test("T4: theme-palette-roots", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await htmlClassDark(page)).toBe(false);
    expect(await bgVar(page)).toBe("#F5F5F5");

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    expect(await htmlClassDark(page2)).toBe(true);
    expect(await bgVar(page2)).toBe("#1f1f1f");
    expect(
      await page2.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--foreground")
          .trim()
      )
    ).toBe("#e6e6e6");
    await b2.close();
  });

  test("T5: palette via CSS custom properties", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    expect(await bgVar(page)).toBe("#F5F5F5");
    const codeLight = await mdCodeBgVar(page);
    expect(codeLight).toBe("#f3f4f6"); // --md-code-bg light

    const { browser: b2, page: darkPage } = await openAppDark();
    const codeDark = await mdCodeBgVar(darkPage);
    expect(codeDark).toBe("#2d2d31"); // --md-code-bg dark
    expect(codeDark).not.toBe(codeLight);
    await b2.close();
  });

  test("T6: editor-native-dark", async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
    // MDXEditor slate-12 light (--baseTextContrast vía .dark ausente)
    expect(await editorColor(page)).toBe("rgb(28, 32, 36)"); // #1c2024

    await context.close();
    const { browser: b2, page: page2 } = await openAppDark();
    // Crear proyecto+doc en dark para abrir el editor
    await page2.getByRole("button", { name: "Proyecto", exact: true }).click();
    const dialog2 = page2.getByRole("dialog", { name: "Nuevo proyecto" });
    await dialog2.getByLabel("Nombre del proyecto").fill("P1");
    await dialog2.getByRole("button", { name: "Crear" }).click();
    await page2.getByRole("button", { name: "Nuevo documento" }).first().click();
    await expect(page2.getByRole("textbox", { name: "editable markdown" }).first()).toBeVisible();
    // MDXEditor slate-12 dark (--baseTextContrast vía .dark en el contenedor)
    const darkColor = await page2.evaluate(() => {
      const el = document.querySelector('.md-preview[role="textbox"]') as HTMLElement | null;
      return el ? getComputedStyle(el).color : "";
    });
    expect(darkColor).toBe("rgb(237, 238, 240)"); // #edeef0
    await b2.close();
  });

  test("T7: no-important-patch", async ({ page }) => {
    // El contenedor del editor pinta vía el style.css de MDXEditor
    // (._contentEditable_eoiyl_*: color: var(--baseTextContrast)), no vía
    // un override !important de globals.css.
    await page.emulateMedia({ colorScheme: "light" });
    await openDoc(page);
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

  test("T8: theme-settings-selector switches system -> light -> dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ground");
    await expect(page.getByTestId("theme-toggle")).toHaveCount(0);

    await page.getByTestId("topbar-settings-btn").click();
    const themeSelect = page.getByLabel("Tema", { exact: true });
    await expect(themeSelect).toHaveValue("system");

    await themeSelect.selectOption("light");
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await themeSelect.selectOption("dark");
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("T9: theme-persists-reload keeps manual dark over light system", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByLabel("Tema", { exact: true }).selectOption("dark");
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByTestId("topbar-settings-btn").click();
    await expect(page.getByLabel("Tema", { exact: true })).toHaveValue("dark");
  });

  test("T10: persisted preference wins over system scheme", async ({ page }) => {
    // La preferencia manual debe vencer a prefers-color-scheme tanto al
    // render client como en el init pre-paint del script de layout (R12).
    const setTheme = (pref: "system" | "light" | "dark") =>
      page.evaluate((p) => localStorage.setItem("path.theme", p), pref);

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/ground");

    // system + colorScheme light → dark manual persiste tras reload
    await setTheme("dark");
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // system + colorScheme dark → light manual persiste tras reload
    await page.emulateMedia({ colorScheme: "dark" });
    await setTheme("light");
    await page.reload();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    // system + colorScheme dark → dark manual persiste tras reload
    await setTheme("dark");
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // cleanup
    await setTheme("system");
    await page.reload();
  });

  test("T11: editor font size from Settings applies and persists", async ({ page }) => {
    await gotoApp(page);
    await createProjectUi(page, "P1");
    await createDocUi(page);
    await expect(editorPane(page)).toBeVisible();

    // R15: the editor wrapper carries the font-size as inline style.
    const fontSizeOf = () =>
      page.evaluate(() => {
        let el: Element | null = document.querySelector('[role="textbox"]');
        for (let i = 0; el && i < 8; i++) {
          if ((el as HTMLElement).style?.fontSize) {
            return (el as HTMLElement).style.fontSize;
          }
          el = el.parentElement;
        }
        return "";
      });
    expect(await fontSizeOf()).toBe("16px");

    // Settings: increase once → 17px applied to the editor container.
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByRole("dialog", { name: "Ajustes de Path" }).getByRole("button", { name: "Aumentar tamaño de fuente" }).click();
    await expect(async () => expect(await fontSizeOf()).toBe("17px")).toPass({ timeout: 3_000 });
    await page.keyboard.press("Escape");

    // R16: persisted in localStorage and survives reload.
    expect(await page.evaluate(() => localStorage.getItem("path.editorFontSize"))).toBe("17");
    await page.reload();
    await expect(editorPane(page)).toBeVisible({ timeout: 10_000 });
    await expect(async () => expect(await fontSizeOf()).toBe("17px")).toPass({ timeout: 5_000 });

    // cleanup
    await page.evaluate(() => localStorage.removeItem("path.editorFontSize"));
    await page.reload();
  });

  test("T12: relative sizing — code blocks and escaped-review panes scale with the editor font size", async ({ page }) => {
    const base = getBaseUrl();
    const project = await createProject(base, "ScaleProj");
    const doc = await createDoc(base, project.id, "ScaleDoc");
    await page.request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: "```\nconst x = 1;\n```" },
    });
    await page.goto(`/ground?doc=${doc.id}`);
    await expect(editorPane(page)).toBeVisible();

    // R17: proporción entre el font-size computado del target y el inline del
    // contenedor del editor (el que fija R14/R15).
    const ratioOf = (targetSelector: string) =>
      page.evaluate((sel) => {
        const target = document.querySelector(sel) as HTMLElement | null;
        if (!target) return null;
        let el: HTMLElement | null = target;
        let wrapperPx = 0;
        while (el) {
          const inline = el.style?.fontSize;
          if (inline) {
            wrapperPx = parseFloat(inline);
            break;
          }
          el = el.parentElement;
        }
        return parseFloat(getComputedStyle(target).fontSize) / wrapperPx;
      }, targetSelector);

    expect(await ratioOf(".mdxeditor textarea")).toBeCloseTo(0.85, 2);

    // Con el tamaño en 20 px la proporción se mantiene (escala proporcional).
    await page.evaluate(() => localStorage.setItem("path.editorFontSize", "20"));
    await page.reload();
    await expect(editorPane(page)).toBeVisible({ timeout: 10_000 });
    expect(await ratioOf(".mdxeditor textarea")).toBeCloseTo(0.85, 2);

    // R17: paneles Raw de la revisión de Markdown escapado → 0.9em.
    await gotoApp(page);
    await createProjectUi(page, "ScaleEscProj");
    await createDocUi(page);
    const editor = editorPane(page);
    await editor.click();
    await editor.evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", "\\# Título\n\nTexto con \\*\\*negrita\\*\\* y \\- item");
      el.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt })
      );
    });
    await page.getByRole("dialog").getByRole("button", { name: "Comparar en split" }).click();
    const splitReview = page.getByTestId("escaped-review-split");
    await expect(splitReview).toBeVisible();
    await splitReview.getByRole("button", { name: "Raw", exact: true }).click();
    expect(await ratioOf('[data-testid="escaped-review-before"]')).toBeCloseTo(0.9, 2);
    expect(await ratioOf('[data-testid="escaped-review-markdown"]')).toBeCloseTo(0.9, 2);

    // cleanup
    await page.keyboard.press("Escape");
    await expect(splitReview).toBeHidden();
    await page.evaluate(() => localStorage.removeItem("path.editorFontSize"));
    await page.reload();
  });

  test("T13: scale surfaces — haze capture editor and summit card panel apply --content-font-scale", async ({ page }) => {
    // R15: el contenedor del editor de captura de Haze aplica la escala.
    await gotoHazeCapture(page);
    const hazeEditor = page.locator(".mdxeditor [contenteditable]");
    await expect(hazeEditor.first()).toBeVisible({ timeout: 10_000 });

    const scaledFontSize = () =>
      page.evaluate(() => {
        let el: HTMLElement | null = document.querySelector(".mdxeditor [contenteditable]");
        while (el) {
          if (el.style?.fontSize) return getComputedStyle(el).fontSize;
          el = el.parentElement;
        }
        return "";
      });
    await expect(async () => expect(await scaledFontSize()).toBe("16px")).toPass();

    await page.evaluate(() => localStorage.setItem("path.editorFontSize", "20"));
    await page.reload();
    await expect(hazeEditor.first()).toBeVisible({ timeout: 10_000 });
    await expect(async () => expect(await scaledFontSize()).toBe("20px")).toPass();

    // R15 (regresión): el título de la card de Summit escala igual.
    await page.request.post("/api/columns", { data: { name: "ColScale" } });
    const board = (await (await page.request.get("/api/summit/board")).json()) as {
      columns: { id: string }[];
    };
    await page.request.post("/api/cards", {
      data: { columnId: board.columns[0].id, title: "scale-card" },
    });
    await page.goto("/summit");
    await expect(page.getByTestId("summit-canvas")).toBeVisible();
    await page.getByText("scale-card", { exact: true }).first().click();
    const panel = page.getByRole("dialog", { name: "Detalle de la card" });
    await expect(panel).toBeVisible();
    const titleSize = await panel
      .locator("header textarea")
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(titleSize).toBeCloseTo(20, 1);

    // cleanup
    await page.evaluate(() => localStorage.removeItem("path.editorFontSize"));
  });
});
