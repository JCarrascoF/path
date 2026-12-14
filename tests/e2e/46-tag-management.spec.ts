/**
 * Path — Gestión global de Tags (tag-management).
 * Spec: docs/product/spec/tag-management.md — T1–T7, 1:1.
 */
import http from "node:http";
import { Pool } from "pg";
import { test, expect, startExtraWorkerServer } from "../helpers/db-fixture";
import { createHazeApi, createTagApi, getHazesApi, getTagsApi } from "../helpers/haze";

test.describe("tag-management", () => {
  test("T1: open-tag-manager-from-topbar-and-palette", async ({ page, request, baseURL }) => {
    const tag = await createTagApi(baseURL!, "shared-tag");
    await createHazeApi(baseURL!, "Haze one", [tag.id]);

    const projRes = await request.post("/api/projects", { data: { name: "Proj 1" } });
    expect(projRes.ok()).toBe(true);
    const proj = (await projRes.json()) as { id: string };

    const docRes = await request.post(`/api/projects/${proj.id}/docs`, {
      data: { title: "Doc 1", contentMdx: "Hello" },
    });
    expect(docRes.ok()).toBe(true);
    const doc = (await docRes.json()) as { id: string };

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await pool.query(
        `INSERT INTO document_tags ("docId", "tagId") VALUES ($1, $2)`,
        [doc.id, tag.id]
      );
    } finally {
      await pool.end();
    }

    const boardRes = await request.get("/api/summit/board");
    expect(boardRes.ok()).toBe(true);
    const board = (await boardRes.json()) as { columns: { id: string }[] };
    const colId = board.columns[0].id;

    const cardRes = await request.post("/api/cards", {
      data: { title: "Card 1", columnId: colId },
    });
    expect(cardRes.ok()).toBe(true);
    const card = (await cardRes.json()) as { id: string };

    const cardTagRes = await request.patch(`/api/cards/${card.id}`, {
      data: { tagIds: [tag.id] },
    });
    expect(cardTagRes.ok()).toBe(true);

    // 1. Open from topbar button in /haze
    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId(`tag-row-${tag.id}`)).toContainText("shared-tag");
    await expect(dialog.getByTestId(`tag-counts-${tag.id}`)).toContainText(
      "Haze 1 · Ground 1 · Summit 1 (3)"
    );

    // Close with Esc
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // 2. Open from CommandPalette (Ctrl+K) in /ground
    await page.goto("/ground");
    await page.keyboard.press("Control+k");
    const paletteDialog = page.getByRole("dialog", { name: /Buscar/i });
    await expect(paletteDialog).toBeVisible();
    await paletteDialog.locator("input").fill("Gestionar tags");
    await paletteDialog.getByRole("button", { name: "Gestionar tags" }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: /Cerrar|Close/ }).first().click();
    await expect(dialog).toBeHidden();

    // 3. Open from topbar button in /summit
    await page.goto("/summit");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    await expect(dialog).toBeVisible();
  });

  test("T2: rename-and-color-tag", async ({ page, baseURL }) => {
    const alpha = await createTagApi(baseURL!, "alpha");
    await createTagApi(baseURL!, "beta");

    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });

    // Attempt case-insensitive collision -> 409 error (click tag name to rename)
    await dialog.getByTestId(`tag-rename-trigger-${alpha.id}`).click();
    await dialog.getByTestId(`tag-edit-name-${alpha.id}`).fill("BETA");
    await dialog.getByTestId(`tag-edit-save-${alpha.id}`).click();
    await expect(dialog.getByTestId("tag-manager-error")).toBeVisible();

    // Valid rename
    await dialog.getByTestId(`tag-edit-name-${alpha.id}`).fill("alpha-renamed");
    await dialog.getByTestId(`tag-edit-save-${alpha.id}`).click();
    await expect(dialog.getByTestId(`tag-row-${alpha.id}`)).toContainText(
      "alpha-renamed"
    );

    // Cancel color popover does not persist
    await dialog.getByTestId(`tag-color-trigger-${alpha.id}`).click();
    await expect(
      dialog.getByTestId(`tag-color-popover-${alpha.id}`)
    ).toBeVisible();
    await dialog.getByTestId(`tag-color-custom-${alpha.id}`).fill("#e11d48");
    await expect(
      dialog.getByTestId(`tag-color-preview-${alpha.id}`)
    ).toHaveAttribute("data-draft-color", "#e11d48");
    await dialog.getByTestId(`tag-color-cancel-${alpha.id}`).click();
    await expect(
      dialog.getByTestId(`tag-color-popover-${alpha.id}`)
    ).toHaveCount(0);

    // Free #RRGGBB color picker via color dot popover
    await dialog.getByTestId(`tag-color-trigger-${alpha.id}`).click();
    await dialog.getByTestId(`tag-color-custom-${alpha.id}`).fill("#12ab34");
    await expect(
      dialog.getByTestId(`tag-color-preview-${alpha.id}`)
    ).toContainText("#12ab34");
    await dialog.getByTestId(`tag-color-save-${alpha.id}`).click();
    await expect(
      dialog.getByTestId(`tag-color-popover-${alpha.id}`)
    ).toHaveCount(0);

    const tags = await getTagsApi(baseURL!);
    const updated = tags.find((t) => t.id === alpha.id);
    expect(updated).toEqual({
      id: alpha.id,
      name: "alpha-renamed",
      color: "#12ab34",
    });

    // "No color" option clears the color
    await dialog.getByTestId(`tag-color-trigger-${alpha.id}`).click();
    await dialog.getByTestId(`tag-color-none-${alpha.id}`).click();
    await dialog.getByTestId(`tag-color-save-${alpha.id}`).click();
    await expect(
      dialog.getByTestId(`tag-color-popover-${alpha.id}`)
    ).toHaveCount(0);
    const tagsAfterClear = await getTagsApi(baseURL!);
    expect(tagsAfterClear.find((t) => t.id === alpha.id)?.color).toBeNull();
  });

  test("T3: merge-tags-transactional", async ({ page, baseURL }) => {
    const srcTag = await createTagApi(baseURL!, "src-tag");
    const dstTag = await createTagApi(baseURL!, "dst-tag");

    const h1 = await createHazeApi(baseURL!, "Shared haze", [srcTag.id, dstTag.id]);
    const h2 = await createHazeApi(baseURL!, "Source only haze", [srcTag.id]);

    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });

    await dialog.getByTestId(`tag-merge-${srcTag.id}`).click();
    await dialog.getByTestId(`tag-merge-select-${srcTag.id}`).selectOption(dstTag.id);
    await dialog.getByTestId(`tag-merge-confirm-${srcTag.id}`).click();

    await expect(dialog.getByTestId(`tag-row-${srcTag.id}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-counts-${dstTag.id}`)).toContainText(
      "Haze 2 · Ground 0 · Summit 0 (2)"
    );

    const tags = await getTagsApi(baseURL!);
    expect(tags.some((t) => t.id === srcTag.id)).toBe(false);

    const hazes = await getHazesApi(baseURL!);
    const h1After = hazes.find((h) => h.id === h1.id);
    const h2After = hazes.find((h) => h.id === h2.id);
    expect(h1After?.tags.map((t) => t.id)).toEqual([dstTag.id]);
    expect(h2After?.tags.map((t) => t.id)).toEqual([dstTag.id]);

    // Batch merge two additional tags into dstTag
    const extraA = await createTagApi(baseURL!, "extra-a");
    const extraB = await createTagApi(baseURL!, "extra-b");
    await createHazeApi(baseURL!, "Haze extra", [extraA.id]);
    await dialog.getByRole("button", { name: /Cerrar|Close/ }).first().click();
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();

    await dialog.getByTestId(`tag-select-${extraA.id}`).check();
    await dialog.getByTestId(`tag-select-${extraB.id}`).check();
    await dialog.getByTestId(`tag-select-${dstTag.id}`).check();
    await dialog.getByTestId("tag-batch-merge-btn").click();
    await dialog.getByTestId("tag-batch-merge-select").selectOption(dstTag.id);
    await dialog.getByTestId("tag-batch-merge-confirm").click();
    await expect(dialog.getByTestId(`tag-row-${extraA.id}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${extraB.id}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-counts-${dstTag.id}`)).toContainText(
      "Haze 3 · Ground 0 · Summit 0 (3)"
    );
  });

  test("T4: delete-tag-with-confirm", async ({ page, baseURL }) => {
    const doomed = await createTagApi(baseURL!, "doomed-tag");
    const batch1 = await createTagApi(baseURL!, "doomed-batch-1");
    const batch2 = await createTagApi(baseURL!, "doomed-batch-2");
    const haze = await createHazeApi(baseURL!, "Tagged haze", [doomed.id]);

    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });

    await dialog.getByTestId(`tag-delete-${doomed.id}`).click();
    const confirmDialog = page.getByRole("dialog", { name: "Borrar tag" });
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText("1");
    await confirmDialog.getByRole("button", { name: "Eliminar" }).click();

    await expect(dialog.getByTestId(`tag-row-${doomed.id}`)).toHaveCount(0);

    // Batch delete batch1 + batch2
    await dialog.getByTestId(`tag-select-${batch1.id}`).check();
    await dialog.getByTestId(`tag-select-${batch2.id}`).check();
    await dialog.getByTestId("tag-batch-delete-btn").click();
    const batchConfirm = page.getByRole("dialog", { name: "Borrar tags seleccionados" });
    await expect(batchConfirm).toBeVisible();
    await batchConfirm.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog.getByTestId(`tag-row-${batch1.id}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${batch2.id}`)).toHaveCount(0);

    const tags = await getTagsApi(baseURL!);
    expect(tags.some((t) => t.id === doomed.id)).toBe(false);

    const hazes = await getHazesApi(baseURL!);
    const hazeAfter = hazes.find((h) => h.id === haze.id);
    expect(hazeAfter?.tags).toEqual([]);
  });

  test("T5: review-tag-proposals-inbox", async ({ page }) => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const dupAId = "tag-dup-a";
    const dupBId = "tag-dup-b";
    const renameTagId = "tag-rename-me";
    const deleteTagId = "tag-delete-me";
    const dismissTagId = "tag-dismiss-me";
    const mergeProposalId = "prop-merge-1";
    const renameProposalId = "prop-rename-1";
    const deleteProposalId = "prop-delete-1";
    const dismissProposalId = "prop-dismiss-1";

    try {
      await pool.query(
        `INSERT INTO tags (id, name, "isAutoGenerated") VALUES
         ($1, 'dup-a', true),
         ($2, 'dup-b', true),
         ($3, 'rename-me', true),
         ($4, 'delete-me', true),
         ($5, 'dismiss-me', true)`,
        [dupAId, dupBId, renameTagId, deleteTagId, dismissTagId]
      );
      await pool.query(
        `INSERT INTO tag_review_proposals (id, kind, "sourceTagId", "targetTagId", "suggestedName", reason, status, "updatedAt") VALUES
         ($1, 'merge', $2, $3, NULL, 'Synonym', 'pending', NOW()),
         ($4, 'rename', $5, NULL, 'renamed-tag', 'Normalize', 'pending', NOW()),
         ($6, 'delete', $7, NULL, NULL, 'Duplicate', 'pending', NOW()),
         ($8, 'rename', $9, NULL, 'dismissed-name', 'Normalize', 'pending', NOW())`,
        [mergeProposalId, dupAId, dupBId, renameProposalId, renameTagId, deleteProposalId, deleteTagId, dismissProposalId, dismissTagId]
      );
    } finally {
      await pool.end();
    }

    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
    const inbox = dialog.getByTestId("tag-proposals-inbox");
    await expect(inbox).toBeVisible();
    await expect(inbox.getByTestId(`tag-proposal-${mergeProposalId}`)).toBeVisible();
    await expect(inbox.getByTestId(`tag-proposal-${renameProposalId}`)).toBeVisible();
    await expect(inbox.getByTestId(`tag-proposal-${deleteProposalId}`)).toBeVisible();
    await expect(inbox.getByTestId(`tag-proposal-${dismissProposalId}`)).toBeVisible();

    // Approve merge proposal
    await inbox.getByTestId(`proposal-approve-${mergeProposalId}`).click();
    await expect(inbox.getByTestId(`tag-proposal-${mergeProposalId}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${dupAId}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${dupBId}`)).toBeVisible();

    // Approve rename proposal
    await inbox.getByTestId(`proposal-approve-${renameProposalId}`).click();
    await expect(inbox.getByTestId(`tag-proposal-${renameProposalId}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${renameTagId}`)).toContainText("renamed-tag");

    // Approve delete proposal
    await inbox.getByTestId(`proposal-approve-${deleteProposalId}`).click();
    await expect(inbox.getByTestId(`tag-proposal-${deleteProposalId}`)).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${deleteTagId}`)).toHaveCount(0);

    // Dismiss rename proposal
    await inbox.getByTestId(`proposal-dismiss-${dismissProposalId}`).click();
    await expect(dialog.getByTestId("tag-proposals-inbox")).toHaveCount(0);
    await expect(dialog.getByTestId(`tag-row-${dismissTagId}`)).toContainText("dismiss-me");
  });

  test("T6: retag-untagged-and-live-status-indicator", async ({ page }) => {
    // 1. Without path_ia configured, controls are hidden.
    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("tag-manager-retag-btn")).toHaveCount(0);
    await expect(dialog.getByTestId("tag-manager-ai-status")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // 2. With path_ia configured, retag button & live status indicator work and refresh on idle.
    const mockJev = http.createServer((req, res) => {
      if (req.url === "/v1/models" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ data: [{ id: "mock-jev" }] }));
        return;
      }
      if (req.url === "/v1/systemone" && req.method === "POST") {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          const parsed = JSON.parse(body) as {
            questions?: Record<string, unknown>;
          };
          const answers = Object.fromEntries(
            Object.keys(parsed.questions ?? {}).map((id) => [
              id,
              { type: "noul", noul: 0.91 },
            ])
          );
          setTimeout(() => {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ answers }));
          }, 700);
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => mockJev.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockJev.address() as { port: number };
    const extra = await startExtraWorkerServer(3420, {
      PATH_JEV_URL: `http://127.0.0.1:${addr.port}`,
    });

    try {
      const tempTag = await createTagApi(extra.baseURL, "temporal");
      const haze = await createHazeApi(extra.baseURL, "Nota sin etiquetas", [tempTag.id]);
      await fetch(`${extra.baseURL}/api/tags/${tempTag.id}`, { method: "DELETE" });
      await createTagApi(extra.baseURL, "general");

      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-tags").click();
      const extraDialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
      await expect(extraDialog.getByTestId("tag-manager-retag-btn")).toBeVisible();
      await extraDialog.getByTestId("tag-manager-retag-btn").click();
      await expect(extraDialog.getByTestId("tag-manager-ai-status")).toBeVisible();
      await expect(extraDialog.getByTestId("tag-manager-ai-status")).toHaveCount(0, {
        timeout: 10000,
      });

      const hazesAfter = await getHazesApi(extra.baseURL);
      const updated = hazesAfter.find((h) => h.id === haze.id);
      expect(updated?.tags.some((t) => t.name === "general")).toBe(true);
    } finally {
      await extra.stop();
      await new Promise<void>((resolve) => mockJev.close(() => resolve()));
    }
  });

  test("T7: suggest-tag-color-with-llm", async ({ page, baseURL }) => {
    // 1. Without LLM configured, suggest button is hidden in color popover.
    const unconfiguredTag = await createTagApi(baseURL!, "plain-tag");
    await page.goto("/haze");
    await page.getByTestId("topbar-settings-btn").click();
    await page.getByTestId("settings-tab-tags").click();
    const dialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
    await dialog.getByTestId(`tag-color-trigger-${unconfiguredTag.id}`).click();
    await expect(
      dialog.getByTestId(`tag-color-suggest-${unconfiguredTag.id}`)
    ).toHaveCount(0);
    await dialog.getByTestId(`tag-color-cancel-${unconfiguredTag.id}`).click();
    await page.keyboard.press("Escape");

    // 2. With PATH_LLM_URL configured, suggest loads draft color without persisting until Save.
    const mockLlm = http.createServer((req, res) => {
      if (req.url === "/v1/models" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ data: [{ id: "mock-llm" }] }));
        return;
      }
      if (req.url === "/v1/chat/completions" && req.method === "POST") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ color: "#10b981" }) } }],
          })
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => mockLlm.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockLlm.address() as { port: number };
    const extra = await startExtraWorkerServer(3421, {
      PATH_LLM_URL: `http://127.0.0.1:${addr.port}`,
    });

    try {
      const llmTag = await createTagApi(extra.baseURL, "nature");
      await page.goto(`${extra.baseURL}/haze`);
      await page.getByTestId("topbar-settings-btn").click();
      await page.getByTestId("settings-tab-tags").click();
      const extraDialog = page.getByRole("dialog", { name: /Ajustes de Path|Path Settings/ });
      await extraDialog.getByTestId(`tag-color-trigger-${llmTag.id}`).click();
      await expect(
        extraDialog.getByTestId(`tag-color-suggest-${llmTag.id}`)
      ).toBeVisible();
      await extraDialog.getByTestId(`tag-color-suggest-${llmTag.id}`).click();

      // Draft updated to #10b981 with visible preview and suggested status, not persisted yet
      await expect(
        extraDialog.getByTestId(`tag-color-preview-${llmTag.id}`)
      ).toHaveAttribute("data-draft-color", "#10b981");
      await expect(
        extraDialog.getByTestId(`tag-color-preview-${llmTag.id}`)
      ).toContainText("#10b981");
      await expect(
        extraDialog.getByTestId(`tag-color-suggest-status-${llmTag.id}`)
      ).toBeVisible();
      const tagsBeforeSave = await getTagsApi(extra.baseURL);
      expect(tagsBeforeSave.find((t) => t.id === llmTag.id)?.color).toBe(
        llmTag.color ?? null
      );

      // Save persists #10b981
      await extraDialog.getByTestId(`tag-color-save-${llmTag.id}`).click();
      await expect(
        extraDialog.getByTestId(`tag-color-popover-${llmTag.id}`)
      ).toHaveCount(0);
      const tagsAfterSave = await getTagsApi(extra.baseURL);
      expect(tagsAfterSave.find((t) => t.id === llmTag.id)?.color).toBe("#10b981");
    } finally {
      await extra.stop();
      await new Promise<void>((resolve) => mockLlm.close(() => resolve()));
    }
  });
});
