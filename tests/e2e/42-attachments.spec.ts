import { expect, startExtraWorkerServer, test } from "../helpers/db-fixture";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getBaseUrl } from "../helpers/api";
import { resetDatabase } from "../helpers/db";

// Minimal valid 1x1 PNG
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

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

test.describe("Attachments (attachments.md)", () => {
  test("T1: upload-image-inline-ground uploads image, persists across reload, and serves 200", async ({
    page,
    request,
  }) => {
    const project = await apiJson<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Ground Attach Proj" }),
    });
    const doc = await apiJson<{ id: string }>(`/api/projects/${project.id}/docs`, {
      method: "POST",
      body: JSON.stringify({ title: "Doc With Image" }),
    });

    await page.goto(`/ground?doc=${doc.id}`);
    const tray = page.getByTestId("attachment-tray");
    await expect(tray).toBeVisible();

    await tray.getByTestId("attachment-file-input").setInputFiles({
      name: "pixel.png",
      mimeType: "image/png",
      buffer: PNG_BYTES,
    });

    const item = tray.getByTestId("attachment-list").locator("li");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("pixel.png");

    const href = await item.locator("a").getAttribute("href");
    expect(href).toMatch(/^\/api\/attachments\/.+/);

    const imgRes = await request.get(href!);
    expect(imgRes.status()).toBe(200);
    expect(imgRes.headers()["content-type"]).toContain("image/png");
    expect(imgRes.headers()["content-disposition"]).toContain("inline");

    await page.reload();
    await expect(page.getByTestId("attachment-list").locator("li")).toContainText("pixel.png");
  });

  test("T2: upload-file-tray-and-download-summit attaches file to card, shows indicator, and deletes", async ({
    page,
    request,
  }) => {
    const board = await apiJson<{ columns: { id: string }[] }>("/api/summit/board");
    const colId = board.columns[0].id;
    const card = await apiJson<{ id: string }>("/api/cards", {
      method: "POST",
      body: JSON.stringify({ title: "Task With File", columnId: colId }),
    });

    await page.goto(`/summit/card/${card.id}`);
    const tray = page.getByTestId("attachment-tray");
    await expect(tray).toBeVisible();

    await tray.getByTestId("attachment-file-input").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello attachment", "utf8"),
    });

    const item = tray.getByTestId("attachment-list").locator("li");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("notes.txt");
    const href = await item.locator("a").getAttribute("href");

    // Board indicator shows count 1
    await expect(page.getByTestId("card-attachments-indicator")).toContainText("1");

    const fileRes = await request.get(href!);
    expect(fileRes.status()).toBe(200);
    expect(fileRes.headers()["content-disposition"]).toContain("attachment");
    expect(await fileRes.text()).toBe("hello attachment");

    // Delete attachment from tray
    await item.getByRole("button", { name: /Eliminar adjunto|Delete attachment/i }).click();
    await expect(tray.getByTestId("attachment-list")).toHaveCount(0);

    const afterDelete = await request.get(href!);
    expect(afterDelete.status()).toBe(404);
  });

  test("T3: haze-attachment-and-grounding attaches in Haze, shows indicator in Overview, and survives ground", async ({
    page,
    request,
  }) => {
    await page.goto("/haze");
    const tray = page.getByTestId("attachment-tray");
    await expect(tray).toBeVisible();

    await tray.getByTestId("attachment-file-input").setInputFiles({
      name: "sketch.png",
      mimeType: "image/png",
      buffer: PNG_BYTES,
    });

    const item = tray.getByTestId("attachment-list").locator("li");
    await expect(item).toHaveCount(1);
    const href = await item.locator("a").getAttribute("href");

    // Overview shows attachment indicator on HazeCard
    await page.getByRole("button", { name: /Overview/i }).click();
    await expect(page.getByTestId("haze-card-attachments")).toContainText("1");

    // Open haze again and ground to a new project
    await page.locator("[data-haze-id]").first().click();
    await expect(page.getByTestId("haze-capture-card")).toBeVisible();
    await page.getByRole("button", { name: /Pasar a Ground|Add to Ground/i }).click();

    await page.getByPlaceholder(/Nombre del proyecto|Project name/i).fill("Grounded Attachments");
    await page.getByRole("button", { name: /Crear y pasar|Create & ground|Confirmar|Confirm/i }).click();

    await page.waitForURL(/\/ground\?doc=/);
    await expect(page.getByTestId("attachment-list").locator("li")).toContainText("sketch.png");

    const res = await request.get(href!);
    expect(res.status()).toBe(200);
  });

  test("T4: security-headers-and-size-limit enforces 413 on oversized upload and safe Content-Disposition on SVG/HTML", async ({
    page,
    request,
  }, testInfo) => {
    // 1. Check safe headers on SVG and HTML on default server
    const project = await apiJson<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Security Proj" }),
    });
    const doc = await apiJson<{ id: string }>(`/api/projects/${project.id}/docs`, {
      method: "POST",
      body: JSON.stringify({ title: "Sec Doc" }),
    });

    const svgRes = await request.post("/api/attachments", {
      multipart: {
        entityType: "document",
        entityId: doc.id,
        file: {
          name: "xss.svg",
          mimeType: "image/svg+xml",
          buffer: Buffer.from("<svg><script>alert(1)</script></svg>", "utf8"),
        },
      },
    });
    expect(svgRes.status()).toBe(201);
    const svgJson = (await svgRes.json()) as { url: string };

    const getSvg = await request.get(svgJson.url);
    expect(getSvg.status()).toBe(200);
    expect(getSvg.headers()["x-content-type-options"]).toBe("nosniff");
    expect(getSvg.headers()["content-disposition"]).toContain("attachment");

    const htmlRes = await request.post("/api/attachments", {
      multipart: {
        entityType: "document",
        entityId: doc.id,
        file: {
          name: "page.html",
          mimeType: "text/html",
          buffer: Buffer.from("<h1>hi</h1>", "utf8"),
        },
      },
    });
    expect(htmlRes.status()).toBe(201);
    const htmlJson = (await htmlRes.json()) as { url: string };
    const getHtml = await request.get(htmlJson.url);
    expect(getHtml.headers()["content-disposition"]).toContain("attachment");
    expect(getHtml.headers()["x-content-type-options"]).toBe("nosniff");

    // 2. Check 413 size limit with custom server configured to 1 MB
    const custom = await startExtraWorkerServer(3200 + testInfo.workerIndex, {
      MAX_ATTACHMENT_SIZE_MB: "1",
    });
    try {
      const pRes = await fetch(`${custom.baseURL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Limit Proj" }),
      });
      const p = (await pRes.json()) as { id: string };
      const dRes = await fetch(`${custom.baseURL}/api/projects/${p.id}/docs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Limit Doc" }),
      });
      const d = (await dRes.json()) as { id: string };

      const bigBuf = Buffer.alloc(1024 * 1024 + 1024, 65);
      await page.goto(`${custom.baseURL}/ground?doc=${d.id}`);
      await page.getByTestId("attachment-file-input").setInputFiles({
        name: "too-big.bin",
        mimeType: "application/octet-stream",
        buffer: bigBuf,
      });

      await expect(page.getByTestId("attachment-error")).toBeVisible();
    } finally {
      await custom.stop();
    }
  });

  test("T5: cascade-delete-cleanup removes disk files when haze, document, or card is deleted", async ({
    request,
  }) => {
    const haze = await apiJson<{ id: string }>("/api/hazes", {
      method: "POST",
      body: JSON.stringify({ contentMdx: "Temp haze" }),
    });
    const hazeAtt = await (
      await request.post("/api/attachments", {
        multipart: {
          entityType: "haze",
          entityId: haze.id,
          file: { name: "h.png", mimeType: "image/png", buffer: PNG_BYTES },
        },
      })
    ).json();

    const project = await apiJson<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Cascade Proj" }),
    });
    const doc = await apiJson<{ id: string }>(`/api/projects/${project.id}/docs`, {
      method: "POST",
      body: JSON.stringify({ title: "Cascade Doc" }),
    });
    const docAtt = await (
      await request.post("/api/attachments", {
        multipart: {
          entityType: "document",
          entityId: doc.id,
          file: { name: "d.png", mimeType: "image/png", buffer: PNG_BYTES },
        },
      })
    ).json();

    const board = await apiJson<{ columns: { id: string }[] }>("/api/summit/board");
    const card = await apiJson<{ id: string }>("/api/cards", {
      method: "POST",
      body: JSON.stringify({ title: "Cascade Card", columnId: board.columns[0].id }),
    });
    const cardAtt = await (
      await request.post("/api/attachments", {
        multipart: {
          entityType: "card",
          entityId: card.id,
          file: { name: "c.png", mimeType: "image/png", buffer: PNG_BYTES },
        },
      })
    ).json();

    await apiJson(`/api/hazes/${haze.id}`, { method: "DELETE" });
    await apiJson(`/api/docs/${doc.id}`, { method: "DELETE" });
    await apiJson(`/api/cards/${card.id}`, { method: "DELETE" });

    expect((await request.get(hazeAtt.url)).status()).toBe(404);
    expect((await request.get(docAtt.url)).status()).toBe(404);
    expect((await request.get(cardAtt.url)).status()).toBe(404);
  });

  test("T6: zip-export-import-roundtrip exports zip with attachments, restores after wipe, and keeps v1 JSON compatibility", async ({
    page,
    request,
  }) => {
    const project = await apiJson<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "Zip Roundtrip Proj" }),
    });
    const doc = await apiJson<{ id: string }>(`/api/projects/${project.id}/docs`, {
      method: "POST",
      body: JSON.stringify({ title: "Zip Doc" }),
    });
    const att = await (
      await request.post("/api/attachments", {
        multipart: {
          entityType: "document",
          entityId: doc.id,
          file: { name: "roundtrip.png", mimeType: "image/png", buffer: PNG_BYTES },
        },
      })
    ).json();

    await page.goto("/ground");
    await page.getByTestId("topbar-settings-btn").click();
    const dialog = page.getByRole("dialog", { name: "Ajustes de Path" });
    await expect(dialog).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      dialog.getByRole("button", { name: "Exportar datos" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^path-export-\d{4}-\d{2}-\d{2}\.zip$/);

    const tmpZip = path.join(os.tmpdir(), `path-att-zip-${Date.now()}.zip`);
    await download.saveAs(tmpZip);

    try {
      // Wipe DB and uploads dir
      await resetDatabase();
      const uploadsDir = process.env.ATTACHMENTS_DIR;
      if (uploadsDir && fs.existsSync(uploadsDir)) {
        fs.rmSync(uploadsDir, { recursive: true, force: true });
      }

      await page.goto("/ground");
      await page.getByTestId("topbar-settings-btn").click();

      const importDialog = page.getByRole("dialog", { name: "Ajustes de Path" });
      await importDialog.getByTestId("settings-import-input").setInputFiles(tmpZip);
      await expect(importDialog.getByRole("status")).toContainText("Importación completada");

      // Attachment binary and metadata are restored
      const restoredRes = await request.get(att.url);
      expect(restoredRes.status()).toBe(200);
      expect(Buffer.from(await restoredRes.body()).equals(PNG_BYTES)).toBe(true);

      // Backwards compatibility: v1 JSON import still works
      const v1Res = await request.post("/api/import", {
        data: {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          appVersion: "0.9.0",
          data: {
            projects: [],
            documents: [],
            hazes: [
              {
                id: "legacy_haze_v1",
                contentMdx: "Legacy v1 haze",
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
            tags: [],
            hazeTags: [],
            documentTags: [],
            columns: [],
            cards: [],
            cardTags: [],
            comments: [],
            savedViews: [],
          },
        },
      });
      expect(v1Res.status()).toBe(200);
    } finally {
      if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip);
    }
  });

  test("T7: max-attachment-mb-ui-config enforces the UI-configured limit and restores the default on reset", async ({
    request,
  }) => {
    const project = await apiJson<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: "UI Limit Proj" }),
    });
    const doc = await apiJson<{ id: string }>(`/api/projects/${project.id}/docs`, {
      method: "POST",
      body: JSON.stringify({ title: "UI Limit Doc" }),
    });

    const patchRes = await request.patch("/api/auto-tag/config", {
      data: { maxAttachmentMb: 1 },
    });
    expect(patchRes.status()).toBe(200);

    const bigFile = Buffer.alloc(2 * 1024 * 1024, 0x42);
    const oversized = await request.post("/api/attachments", {
      multipart: {
        entityType: "document",
        entityId: doc.id,
        file: { name: "big.bin", mimeType: "application/octet-stream", buffer: bigFile },
      },
    });
    expect(oversized.status()).toBe(413);

    const delRes = await request.delete("/api/auto-tag/config");
    expect(delRes.status()).toBe(200);

    const accepted = await request.post("/api/attachments", {
      multipart: {
        entityType: "document",
        entityId: doc.id,
        file: { name: "big.bin", mimeType: "application/octet-stream", buffer: bigFile },
      },
    });
    expect(accepted.status()).toBe(201);
  });
});
