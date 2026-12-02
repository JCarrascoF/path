import { expect, test } from "../helpers/db-fixture";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getBaseUrl } from "../helpers/api";
import { resetDatabase } from "../helpers/db";

async function apiJson<T>(urlPath: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getBaseUrl()}${urlPath}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`${init?.method ?? "GET"} ${urlPath} failed: ${res.status} ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

async function seedAllSubapps() {
  // Tags
  const archTag = await apiJson<{ id: string }>("/api/tags", {
    method: "POST",
    body: JSON.stringify({ name: "Architecture" }),
  });
  const ideaTag = await apiJson<{ id: string }>("/api/tags", {
    method: "POST",
    body: JSON.stringify({ name: "Idea" }),
  });
  const urgentTag = await apiJson<{ id: string }>("/api/tags", {
    method: "POST",
    body: JSON.stringify({ name: "Urgent" }),
  });

  // Ground: project + parent doc (via grounded haze so it has a DocumentTag) + child doc
  const project = await apiJson<{ id: string; name: string }>("/api/projects", {
    method: "POST",
    body: JSON.stringify({ name: "Portability Project" }),
  });
  const hazeToGround = await apiJson<{ id: string }>("/api/hazes", {
    method: "POST",
    body: JSON.stringify({ contentMdx: "# Parent\nHello", tagIds: [archTag.id] }),
  });
  const grounded = await apiJson<{ docId: string }>(
    `/api/hazes/${hazeToGround.id}/ground`,
    {
      method: "POST",
      body: JSON.stringify({ projectId: project.id, title: "Parent Doc" }),
    }
  );
  const parentDoc = { id: grounded.docId };
  const childDoc = await apiJson<{ id: string }>(`/api/docs/${parentDoc.id}/children`, {
    method: "POST",
    body: JSON.stringify({
      title: "Child Doc",
      contentMdx: "Child content",
    }),
  });

  // Haze: haze + tag
  const haze = await apiJson<{ id: string }>("/api/hazes", {
    method: "POST",
    body: JSON.stringify({ contentMdx: "Quick idea for export", tagIds: [ideaTag.id] }),
  });

  // Summit: board (auto-seeds default columns) + card linked to doc + tag + comment + savedView
  const board = await apiJson<{ columns: { id: string; name: string }[] }>("/api/summit/board");
  const firstCol = board.columns[0];
  const card = await apiJson<{ id: string }>("/api/cards", {
    method: "POST",
    body: JSON.stringify({
      columnId: firstCol.id,
      title: "Verify portability",
      descriptionMdx: "Check all fields",
      priority: "high",
      sourceDocumentId: parentDoc.id,
    }),
  });
  await apiJson(`/api/cards/${card.id}`, {
    method: "PATCH",
    body: JSON.stringify({ tagIds: [urgentTag.id] }),
  });
  const comment = await apiJson<{ id: string }>(`/api/cards/${card.id}/comments`, {
    method: "POST",
    body: JSON.stringify({ body: "First comment" }),
  });
  const savedView = await apiJson<{ id: string }>("/api/saved-views", {
    method: "POST",
    body: JSON.stringify({ name: "Urgent tag", criteria: { tagIds: [urgentTag.id] } }),
  });

  return { project, parentDoc, childDoc, haze, firstCol, card, comment, savedView, tags: { urgent: urgentTag } };
}

/**
 * E2E — Data Portability (docs/product/spec/data-portability.md)
 * 1:1 with T1–T6.
 */
test.describe("data-portability", () => {
  test.beforeEach(async () => {
    await resetDatabase();
  });

  test("T1: export-json-all-subapps returns schemaVersion 1 with all entities", async ({
    request,
  }) => {
    const seeded = await seedAllSubapps();

    const res = await request.get("/api/export?format=json");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-disposition"]).toMatch(/attachment; filename="path-export-/);

    const payload = await res.json();
    expect(payload.schemaVersion).toBe(1);
    expect(typeof payload.exportedAt).toBe("string");
    expect(typeof payload.appVersion).toBe("string");

    expect(payload.data.projects.some((p: { id: string }) => p.id === seeded.project.id)).toBe(true);
    expect(
      payload.data.documents.some(
        (d: { id: string; parentId: string | null }) =>
          d.id === seeded.childDoc.id && d.parentId === seeded.parentDoc.id
      )
    ).toBe(true);
    expect(payload.data.hazes.some((h: { id: string }) => h.id === seeded.haze.id)).toBe(true);
    expect(payload.data.tags.length).toBeGreaterThanOrEqual(3);
    expect(payload.data.hazeTags.length).toBeGreaterThanOrEqual(1);
    expect(payload.data.documentTags.length).toBeGreaterThanOrEqual(1);
    expect(
      payload.data.cards.some(
        (c: { id: string; sourceDocumentId: string | null }) =>
          c.id === seeded.card.id && c.sourceDocumentId === seeded.parentDoc.id
      )
    ).toBe(true);
    expect(payload.data.cardTags.length).toBeGreaterThanOrEqual(1);
    expect(payload.data.comments.some((c: { id: string }) => c.id === seeded.comment.id)).toBe(true);
    expect(payload.data.savedViews.some((v: { id: string }) => v.id === seeded.savedView.id)).toBe(
      true
    );
  });

  test("T2: import-merge-empty-and-reload restores all entities and relations", async ({
    request,
  }) => {
    const seeded = await seedAllSubapps();
    const exported = await (await request.get("/api/export?format=json")).json();

    await resetDatabase();

    const importRes = await request.post("/api/import", { data: exported });
    expect(importRes.status()).toBe(200);
    const importBody = await importRes.json();
    expect(importBody.ok).toBe(true);
    expect(importBody.summary.created.projects).toBe(1);
    expect(importBody.summary.created.documents).toBe(2);
    expect(importBody.summary.created.hazes).toBe(1);
    expect(importBody.summary.created.cards).toBe(1);
    expect(importBody.summary.created.comments).toBe(1);
    expect(importBody.summary.created.savedViews).toBe(1);

    const reExported = await (await request.get("/api/export?format=json")).json();
    expect(reExported.data.projects[0].id).toBe(seeded.project.id);
    const restoredChild = reExported.data.documents.find(
      (d: { id: string }) => d.id === seeded.childDoc.id
    );
    expect(restoredChild?.parentId).toBe(seeded.parentDoc.id);
    const restoredCard = reExported.data.cards.find(
      (c: { id: string }) => c.id === seeded.card.id
    );
    expect(restoredCard?.sourceDocumentId).toBe(seeded.parentDoc.id);
    expect(reExported.data.hazeTags).toHaveLength(1);
    expect(reExported.data.documentTags).toHaveLength(1);
    expect(reExported.data.cardTags).toHaveLength(1);
    const restoredView = reExported.data.savedViews.find(
      (v: { id: string }) => v.id === seeded.savedView.id
    );
    expect(restoredView?.criteria).toEqual({
      tagIds: [seeded.tags.urgent.id],
      text: "",
      order: "manual",
      includeArchived: false,
    });
  });

  test("T3: import-merge-collisions deduplicates tags/columns and preserves existing entities", async ({
    request,
  }) => {
    const seeded = await seedAllSubapps();
    const exported = await (await request.get("/api/export?format=json")).json();

    // Reset DB and create colliding items with different IDs for Tag and Column, plus same ID via re-import
    await resetDatabase();
    // Seed default columns on a fresh board (same names, new IDs)
    await apiJson("/api/summit/board");
    // Create a haze with a case-variant tag
    const lowerIdeaTag = await apiJson<{ id: string }>("/api/tags", {
      method: "POST",
      body: JSON.stringify({ name: "idea" }),
    });

    // Explicit name-match collision for Column: "Hecho" is NOT part of the
    // board seed, so any surviving same-name column can only come from the
    // colliding one (a match by exported id is impossible).
    const exportedHechoCol = exported.data.columns.find(
      (c: { name: string }) => c.name === "Hecho"
    );
    expect(exportedHechoCol).toBeDefined();
    const collidingCol = await apiJson<{ id: string; name: string }>("/api/columns", {
      method: "POST",
      body: JSON.stringify({ name: "Hecho" }),
    });
    expect(collidingCol.id).not.toBe(exportedHechoCol.id);
    const existingHaze = await apiJson<{ id: string }>("/api/hazes", {
      method: "POST",
      body: JSON.stringify({ contentMdx: "Existing haze", tagIds: [lowerIdeaTag.id] }),
    });

    // Import exported payload (contains "Idea" tag, default columns, plus Project/Docs/Haze/Card)
    const firstImport = await (await request.post("/api/import", { data: exported })).json();
    expect(firstImport.summary.skipped.tags).toBeGreaterThanOrEqual(1);
    expect(firstImport.summary.skipped.columns).toBeGreaterThanOrEqual(1);
    expect(firstImport.summary.created.projects).toBe(1);
    expect(firstImport.summary.created.hazes).toBe(1);

    // Re-import exact same payload: existing haze/project/docs/cards should all be skipped
    const secondImport = await (await request.post("/api/import", { data: exported })).json();
    expect(secondImport.summary.skipped.projects).toBe(1);
    expect(secondImport.summary.skipped.hazes).toBe(1);
    expect(secondImport.summary.skipped.documents).toBe(2);
    expect(secondImport.summary.skipped.cards).toBe(1);
    expect(secondImport.summary.created.projects).toBe(0);

    const after = await (await request.get("/api/export?format=json")).json();
    const ideaTags = after.data.tags.filter(
      (t: { name: string }) => t.name.toLowerCase() === "idea"
    );
    expect(ideaTags).toHaveLength(1);
    expect(ideaTags[0].id).toBe(lowerIdeaTag.id);

    // The exported column must NOT have been created as a new duplicate:
    // the payload's column id is gone (merged into an existing one by name).
    const payloadHechoId = exportedHechoCol.id;
    const afterCols = after.data.columns.filter(
      (c: { id: string; name: string }) => c.name === collidingCol.name
    );
    // At most: seed "Hecho" + colliding "Hecho" = 2 (both pre-existing, untouched).
    // The payload's own "Hecho" (payloadHechoId) must NOT appear.
    expect(afterCols.some((c: { id: string }) => c.id === payloadHechoId)).toBe(false);
    expect(afterCols.length).toBeLessThanOrEqual(2);
    // The card's columnId must resolve to an existing (non-payload) column.
    const restoredCard = after.data.cards.find(
      (c: { id: string }) => c.id === seeded.card.id
    );
    expect(restoredCard).toBeDefined();
    expect(restoredCard!.columnId).not.toBe(payloadHechoId);
    expect(after.data.hazes.some((h: { id: string }) => h.id === seeded.haze.id)).toBe(true);
    expect(after.data.hazes.some((h: { id: string }) => h.id === existingHaze.id)).toBe(true);
  });

  test("T4: import-invalid-payload-atomic rejects malformed JSON or bad schemaVersion without DB changes", async ({
    request,
  }) => {
    await apiJson("/api/hazes", {
      method: "POST",
      body: JSON.stringify({ contentMdx: "Untouched haze" }),
    });

    const badJsonRes = await request.post("/api/import", {
      headers: { "Content-Type": "application/json" },
      data: "{not-valid-json",
    });
    expect(badJsonRes.status()).toBe(400);

    const badVersionRes = await request.post("/api/import", {
      data: { schemaVersion: 99, data: {} },
    });
    expect(badVersionRes.status()).toBe(400);

    const after = await (await request.get("/api/export?format=json")).json();
    expect(after.data.hazes).toHaveLength(1);
    expect(after.data.hazes[0].contentMdx).toBe("Untouched haze");
  });

  test("T5: ui-settings-export-import downloads .zip and imports via Settings modal", async ({
    page,
  }) => {
    await seedAllSubapps();

    await page.goto("/ground");
    await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
    await page.getByRole("menuitem", { name: "Ajustes" }).click();

    const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
    await expect(dialog).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Exportar datos" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^path-export-\d{4}-\d{2}-\d{2}\.zip$/);

    const tmpFile = path.join(os.tmpdir(), `path-ui-test-${Date.now()}.zip`);
    await download.saveAs(tmpFile);

    try {
      await resetDatabase();
      await page.goto("/ground");
      await expect(page.getByText("Portability Project")).toHaveCount(0);

      await page.getByRole("button", { name: "Cambiar de sub-app" }).click();
      await page.getByRole("menuitem", { name: "Ajustes" }).click();

      const importDialog = page.getByRole("dialog", { name: "Ajustes de Path" });
      await importDialog.getByTestId("settings-import-input").setInputFiles(tmpFile);
      await expect(importDialog.getByRole("status")).toContainText("Importación completada");

      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Portability Project", exact: true })
      ).toBeVisible();
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  test("T6: cli-scripts-export-import are executable and run export -> import cycle", async ({
    request,
  }) => {
    const root = process.cwd();
    const exportScript = path.join(root, "scripts", "export-data.sh");
    const importScript = path.join(root, "scripts", "import-data.sh");

    fs.accessSync(exportScript, fs.constants.X_OK);
    fs.accessSync(importScript, fs.constants.X_OK);

    const seeded = await seedAllSubapps();
    const tmpFile = path.join(os.tmpdir(), `path-cli-test-${Date.now()}.json`);

    try {
      const base = getBaseUrl();
      execFileSync("bash", [exportScript, tmpFile, `--url=${base}`], { encoding: "utf8" });
      expect(fs.existsSync(tmpFile)).toBe(true);

      await resetDatabase();

      const out = execFileSync("bash", [importScript, tmpFile, `--url=${base}`], {
        encoding: "utf8",
      });
      expect(out).toContain("Import complete");

      const after = await (await request.get("/api/export?format=json")).json();
      expect(after.data.projects.some((p: { id: string }) => p.id === seeded.project.id)).toBe(
        true
      );
      expect(after.data.hazes.some((h: { id: string }) => h.id === seeded.haze.id)).toBe(true);
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });
});
