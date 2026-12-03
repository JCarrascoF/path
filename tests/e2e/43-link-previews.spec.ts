import { expect, test } from "../helpers/db-fixture";

/**
 * E2E — Link Previews (docs/product/spec/link-previews.md)
 * 1:1 with T1–T6.
 */

async function pasteTextInEditor(
  editor: import("@playwright/test").Locator,
  text: string
) {
  await editor.click();
  await editor.evaluate((el, value) => {
    const dt = new DataTransfer();
    dt.setData("text/plain", value);
    const event = new ClipboardEvent("paste", {
      clipboardData: dt,
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(event);
  }, text);
}

test.describe("link-previews", () => {
  test.use({ serviceWorkers: "block" });
  test("T1: external-link-preview-ground pastes standard markdown link and shows compact preview", async ({
    page,
    request,
  }) => {
    const projRes = await request.post("/api/projects", { data: { name: "PreviewProj" } });
    const proj = await projRes.json();
    const docRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Link Doc", contentMdx: "" },
    });
    const doc = await docRes.json();

    await page.route(/\/api\/link-preview/, async (route) => {
      const url = new URL(route.request().url()).searchParams.get("url") ?? "";
      if (url === "https://example.com/article") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            kind: "external",
            url,
            domain: "example.com",
            title: "Example Article Title",
            description: "Detailed summary of the example article.",
            image: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`/ground?doc=${doc.id}`);
    const editor = page.locator('[contenteditable="true"]').first();
    await expect(editor).toBeVisible();

    await pasteTextInEditor(editor, "https://example.com/article");

    const card = page.locator('[data-link-preview-card="external"]').first();
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-link-preview-mode", "compact");
    await expect(card).toHaveAttribute("target", "_blank");
    await expect(card).toHaveAttribute("rel", /noopener/);
    await expect(card).toContainText("Example Article Title");
    await expect(card).toContainText("example.com");

    // Wait for autosave and verify portable Markdown without JSX tags
    await page.waitForTimeout(800);
    const savedRes = await request.get(`/api/docs/${doc.id}`);
    const saved = await savedRes.json();
    expect(saved.contentMdx).toContain("https://example.com/article");
    expect(saved.contentMdx).not.toContain("<LinkPreview");
  });

  test("T2: configurable-detail-levels switches compact -> rich -> off live and persists", async ({
    page,
    request,
  }) => {
    const projRes = await request.post("/api/projects", { data: { name: "ModeProj" } });
    const proj = await projRes.json();
    const docRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Mode Doc" },
    });
    const doc = await docRes.json();
    await request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: "[Article](https://example.com/rich)" },
    });

    let previewCalls = 0;
    await page.route(/\/api\/link-preview/, async (route) => {
      previewCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kind: "external",
          url: "https://example.com/rich",
          domain: "example.com",
          title: "Rich Preview Title",
          description: "Rich preview description text.",
          image: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
        }),
      });
    });

    await page.goto(`/ground?doc=${doc.id}`);
    const card = page.locator('[data-link-preview-card="external"]').first();
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-link-preview-mode", "compact");
    await expect(card).not.toContainText("Rich preview description text.");

    // Switch to rich in Settings
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();
    const select = page.getByLabel("Previews de enlaces");
    await select.selectOption("rich");
    await page.keyboard.press("Escape");

    await expect(card).toHaveAttribute("data-link-preview-mode", "rich");
    await expect(card).toContainText("Rich preview description text.");
    await expect(card.locator("img")).toHaveCount(1); // og:image

    // Switch to off in Settings
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();
    await page.getByLabel("Previews de enlaces").selectOption("off");
    await page.keyboard.press("Escape");

    await expect(page.locator('[data-link-preview-card]')).toHaveCount(0);

    // Reload and verify off persists with zero API calls
    const callsBeforeReload = previewCalls;
    await page.reload();
    await expect(page.locator('[contenteditable="true"]').first()).toBeVisible();
    await page.waitForTimeout(300);
    expect(previewCalls).toBe(callsBeforeReload);
    await expect(page.locator('[data-link-preview-card]')).toHaveCount(0);
  });

  test("T3: haze-and-summit-editors render previews for standalone links only", async ({
    page,
    request,
  }) => {
    await page.route(/\/api\/link-preview/, async (route) => {
      const url = new URL(route.request().url()).searchParams.get("url") ?? "";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kind: "external",
          url,
          domain: "example.org",
          title: "Example Org Page",
        }),
      });
    });

    // Haze Capture
    await page.goto("/haze/capture");
    const hazeEditor = page.locator('[contenteditable="true"]').first();
    await expect(hazeEditor).toBeVisible();
    await pasteTextInEditor(hazeEditor, "https://example.org/haze");
    await expect(page.locator('[data-link-preview-card="external"]')).toContainText(
      "Example Org Page"
    );

    // Summit CardPanel
    const boardRes = await request.get("/api/summit/board");
    const board = await boardRes.json();
    const cardRes = await request.post("/api/cards", {
      data: {
        columnId: board.columns[0].id,
        title: "Preview Card",
      },
    });
    const card = await cardRes.json();
    await request.patch(`/api/cards/${card.id}`, {
      data: {
        descriptionMdx:
          "Inline [Link](https://example.org/inline) in prose.\n\n[Standalone](https://example.org/card)",
      },
    });

    await page.goto(`/summit/card/${card.id}`);
    const previews = page.locator('[data-link-preview-card="external"]');
    await expect(previews).toHaveCount(1);
    await expect(previews.first()).toContainText("Example Org Page");
  });

  test("T4: existing-doc-and-inline-exclusion renders preview only for standalone link paragraph", async ({
    page,
    request,
  }) => {
    const projRes = await request.post("/api/projects", { data: { name: "InlineProj" } });
    const proj = await projRes.json();
    const docRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Mixed Links" },
    });
    const doc = await docRes.json();
    await request.put(`/api/docs/${doc.id}`, {
      data: {
        contentMdx:
          "Read [Inline](https://example.com/inline) inside text.\n\n[Standalone](https://example.com/standalone)",
      },
    });

    await page.route(/\/api\/link-preview/, async (route) => {
      const url = new URL(route.request().url()).searchParams.get("url") ?? "";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          kind: "external",
          url,
          domain: "example.com",
          title: url.includes("standalone") ? "Standalone Title" : "Inline Title",
        }),
      });
    });

    await page.goto(`/ground?doc=${doc.id}`);
    const cards = page.locator('[data-link-preview-card="external"]');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Standalone Title");
  });

  test("T5: internal-path-deep-links resolve from DB and navigate in same tab", async ({
    page,
    request,
  }) => {
    const projRes = await request.post("/api/projects", { data: { name: "Atlas" } });
    const proj = await projRes.json();
    const targetDocRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Target Architecture" },
    });
    const targetDoc = await targetDocRes.json();
    await request.put(`/api/docs/${targetDoc.id}`, {
      data: { contentMdx: "Hello" },
    });

    const boardRes = await request.get("/api/summit/board");
    const board = await boardRes.json();
    const targetCardRes = await request.post("/api/cards", {
      data: { columnId: board.columns[0].id, title: "Target Task Card" },
    });
    const targetCard = await targetCardRes.json();

    const sourceDocRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Hub Doc" },
    });
    const sourceDoc = await sourceDocRes.json();
    await request.put(`/api/docs/${sourceDoc.id}`, {
      data: {
        contentMdx: `[/ground?doc=${targetDoc.id}](/ground?doc=${targetDoc.id})\n\n[/summit/card/${targetCard.id}](/summit/card/${targetCard.id})`,
      },
    });

    await page.goto(`/ground?doc=${sourceDoc.id}`);
    const cards = page.locator('[data-link-preview-card="internal"]');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText("Target Architecture");
    await expect(cards.nth(0)).toContainText("Ground · Atlas");
    await expect(cards.nth(1)).toContainText("Target Task Card");
    await expect(cards.nth(1)).toContainText(`Summit · ${board.columns[0].name}`);

    // Verify full URL behind reverse proxy headers resolves as internal link
    const proxyRes = await request.get(
      "/api/link-preview?url=" +
        encodeURIComponent(`https://path.example.test/ground?doc=${targetDoc.id}`),
      {
        headers: {
          "x-forwarded-host": "path.example.test",
          "x-forwarded-proto": "https",
        },
      }
    );
    expect(proxyRes.status()).toBe(200);
    const proxyJson = await proxyRes.json();
    expect(proxyJson.kind).toBe("internal");
    expect(proxyJson.title).toBe("Target Architecture");

    // Click internal Ground link -> navigates in same tab
    await cards.nth(0).click();
    await expect(page).toHaveURL(new RegExp(`/ground\\?doc=${targetDoc.id}`));
  });

  test("T6: ssrf-block-and-silent-fallback rejects private IPs and hides failed external previews", async ({
    page,
    request,
  }) => {
    const loopbackRes = await request.get(
      "/api/link-preview?url=" + encodeURIComponent("http://127.0.0.1:3000/")
    );
    expect(loopbackRes.status()).toBe(400);

    const privateRes = await request.get(
      "/api/link-preview?url=" + encodeURIComponent("http://192.168.1.10/admin")
    );
    expect(privateRes.status()).toBe(400);

    const projRes = await request.post("/api/projects", { data: { name: "FailProj" } });
    const proj = await projRes.json();
    const docRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Failing Link" },
    });
    const doc = await docRes.json();
    await request.put(`/api/docs/${doc.id}`, {
      data: { contentMdx: "[Broken](https://broken.invalid/page)" },
    });

    await page.route(/\/api\/link-preview/, async (route) => {
      await route.fulfill({ status: 502, body: JSON.stringify({ error: "Upstream failed" }) });
    });

    await page.goto(`/ground?doc=${doc.id}`);
    await expect(page.locator('[contenteditable="true"]').first()).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.locator('[data-link-preview-card]')).toHaveCount(0);
    await expect(page.locator('[data-link-preview-loading]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Broken" })).toBeVisible();
  });
});
