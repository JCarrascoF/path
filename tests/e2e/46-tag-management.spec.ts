/**
 * Path — Gestión global de Tags (tag-management).
 * Spec: docs/product/spec/tag-management.md — T1–T5, 1:1.
 */
import { Pool } from "pg";
import { test, expect } from "../helpers/db-fixture";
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
    await page.getByTestId("tag-manager-button").click();
    const dialog = page.getByRole("dialog", { name: "Gestionar tags" });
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
    await dialog.getByTestId("tag-manager-close").click();
    await expect(dialog).toBeHidden();

    // 3. Open from topbar button in /summit
    await page.goto("/summit");
    await page.getByTestId("tag-manager-button").click();
    await expect(dialog).toBeVisible();
  });

  test("T2: rename-and-color-tag", async ({ page, baseURL }) => {
    const alpha = await createTagApi(baseURL!, "alpha");
    await createTagApi(baseURL!, "beta");

    await page.goto("/haze");
    await page.getByTestId("tag-manager-button").click();
    const dialog = page.getByRole("dialog", { name: "Gestionar tags" });

    // Attempt case-insensitive collision -> 409 error
    await dialog.getByTestId(`tag-edit-${alpha.id}`).click();
    await dialog.getByTestId(`tag-edit-name-${alpha.id}`).fill("BETA");
    await dialog.getByTestId(`tag-edit-save-${alpha.id}`).click();
    await expect(dialog.getByTestId("tag-manager-error")).toBeVisible();

    // Valid rename + color change
    await dialog.getByTestId(`tag-edit-name-${alpha.id}`).fill("alpha-renamed");
    await dialog.getByTestId(`tag-color-blue-${alpha.id}`).click();
    await dialog.getByTestId(`tag-edit-save-${alpha.id}`).click();
    await expect(dialog.getByTestId(`tag-row-${alpha.id}`)).toContainText(
      "alpha-renamed"
    );

    const tags = await getTagsApi(baseURL!);
    const updated = tags.find((t) => t.id === alpha.id);
    expect(updated).toEqual({
      id: alpha.id,
      name: "alpha-renamed",
      color: "blue",
    });
  });

  test("T3: merge-tags-transactional", async ({ page, baseURL }) => {
    const srcTag = await createTagApi(baseURL!, "src-tag");
    const dstTag = await createTagApi(baseURL!, "dst-tag");

    const h1 = await createHazeApi(baseURL!, "Shared haze", [srcTag.id, dstTag.id]);
    const h2 = await createHazeApi(baseURL!, "Source only haze", [srcTag.id]);

    await page.goto("/haze");
    await page.getByTestId("tag-manager-button").click();
    const dialog = page.getByRole("dialog", { name: "Gestionar tags" });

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
  });

  test("T4: delete-tag-with-confirm", async ({ page, baseURL }) => {
    const doomed = await createTagApi(baseURL!, "doomed-tag");
    const haze = await createHazeApi(baseURL!, "Tagged haze", [doomed.id]);

    await page.goto("/haze");
    await page.getByTestId("tag-manager-button").click();
    const dialog = page.getByRole("dialog", { name: "Gestionar tags" });

    await dialog.getByTestId(`tag-delete-${doomed.id}`).click();
    const confirmDialog = page.getByRole("dialog", { name: "Borrar tag" });
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText("1");
    await confirmDialog.getByRole("button", { name: "Eliminar" }).click();

    await expect(dialog.getByTestId(`tag-row-${doomed.id}`)).toHaveCount(0);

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
    await page.getByTestId("tag-manager-button").click();
    const dialog = page.getByRole("dialog", { name: "Gestionar tags" });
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
});
