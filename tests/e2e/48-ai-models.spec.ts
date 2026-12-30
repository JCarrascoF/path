/**
 * Haze — Gestión local de modelos IA (Hugging Face inspect/download + modelos locales).
 * Spec: docs/haze/spec/ai-models.md — T1–T4, 1:1.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { expect, startExtraWorkerServer, test } from "../helpers/db-fixture";

type MockHfConfig = {
  slowChunkDelayMs?: number;
};

function startMockHfServer(cfg: MockHfConfig = {}): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const payloadBytes = Buffer.alloc(64 * 1024, 0x41);

  const server = http.createServer((req, res) => {
    const url = req.url ?? "/";

    if (url.startsWith("/api/models/org/gguf-repo")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          siblings: [
            { rfilename: "README.md", size: 120 },
            { rfilename: "existing-model.gguf", size: 2048 },
            { rfilename: "new-model-Q4_K_M.gguf", size: 4096 },
          ],
        })
      );
      return;
    }

    if (url.startsWith("/api/models/org/mlx-repo")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          siblings: [
            { rfilename: "config.json", size: 512 },
            { rfilename: "model.safetensors", size: 1048576 },
          ],
        })
      );
      return;
    }

    if (url.startsWith("/api/models/org/dl-repo")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          siblings: [{ rfilename: "qwen3-4b-Q4_K_M.gguf", size: payloadBytes.length }],
        })
      );
      return;
    }

    if (url.startsWith("/api/models/org/slow-repo")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          siblings: [{ rfilename: "slow-model.gguf", size: payloadBytes.length * 4 }],
        })
      );
      return;
    }

    if (url === "/org/dl-repo/resolve/main/qwen3-4b-Q4_K_M.gguf") {
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(payloadBytes.length),
      });
      const half = payloadBytes.subarray(0, payloadBytes.length / 2);
      const rest = payloadBytes.subarray(payloadBytes.length / 2);
      res.write(half);
      setTimeout(() => {
        if (!res.destroyed) {
          res.end(rest);
        }
      }, 200);
      return;
    }

    if (url === "/org/slow-repo/resolve/main/slow-model.gguf") {
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(payloadBytes.length * 4),
      });
      res.write(payloadBytes.subarray(0, 1024));
      const timer = setTimeout(() => {
        if (!res.destroyed) {
          res.end(payloadBytes);
        }
      }, cfg.slowChunkDelayMs ?? 15_000);
      req.on("close", () => clearTimeout(timer));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

function startMockSidecar(models: string[]): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer((req, res) => {
    if (req.url === "/v1/models" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ data: models.map((id) => ({ id })) }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

async function openAiSettings(page: import("@playwright/test").Page, baseUrl: string) {
  await page.goto(`${baseUrl}/haze`);
  await page.getByTestId("topbar-settings-btn").click();
  await page.getByTestId("settings-tab-ai").click();
  await expect(page.getByTestId("settings-path-ia-section")).toBeVisible();
  await expect(page.getByTestId("local-models-manager")).toBeVisible();
}

test.describe("48-ai-models", () => {
  test("T1: hf-inspect-gguf-and-non-gguf — lists .gguf with size/status and warns on non-GGUF repo", async ({
    page,
  }, testInfo) => {
    const modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-models-t1-"));
    fs.writeFileSync(path.join(modelsDir, "existing-model.gguf"), Buffer.alloc(2048, 0x01));

    const hf = await startMockHfServer();
    const srv = await startExtraWorkerServer(3480 + testInfo.workerIndex, {
      PATH_HF_BASE_URL: hf.baseUrl,
      PATH_MODELS_DIR: modelsDir,
    });

    try {
      await page.request.delete(`${srv.baseURL}/api/auto-tag/config`);
      await openAiSettings(page, srv.baseURL);

      // Inspect GGUF repo
      await page.getByTestId("hf-repo-input").fill("org/gguf-repo");
      await page.getByTestId("hf-inspect-btn").click();
      await expect(page.getByTestId("hf-inspect-results")).toBeVisible();

      await expect(page.getByTestId("hf-file-row-existing-model.gguf")).toBeVisible();
      await expect(page.getByTestId("hf-file-downloaded-existing-model.gguf")).toBeVisible();
      await expect(page.getByTestId("hf-file-row-new-model-Q4_K_M.gguf")).toBeVisible();
      await expect(page.getByTestId("hf-download-btn-new-model-Q4_K_M.gguf")).toBeVisible();

      // Inspect non-GGUF (MLX/safetensors) repo
      await page.getByTestId("hf-repo-input").fill("org/mlx-repo");
      await page.getByTestId("hf-inspect-btn").click();
      await expect(page.getByTestId("hf-inspect-warning")).toBeVisible();
      await expect(page.getByTestId("hf-inspect-warning")).toContainText(/gguf/i);
    } finally {
      await srv.stop();
      await hf.close();
      fs.rmSync(modelsDir, { recursive: true, force: true });
    }
  });

  test("T2: hf-download-progress-and-assign — downloads atomically with live progress and assigns to LLM", async ({
    page,
  }, testInfo) => {
    const modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-models-t2-"));
    const hf = await startMockHfServer();
    const sidecar = await startMockSidecar(["qwen3-4b-Q4_K_M.gguf"]);
    const srv = await startExtraWorkerServer(3490 + testInfo.workerIndex, {
      PATH_HF_BASE_URL: hf.baseUrl,
      PATH_MODELS_DIR: modelsDir,
      PATH_LLM_URL: sidecar.url,
    });

    try {
      await page.request.delete(`${srv.baseURL}/api/auto-tag/config`);
      await openAiSettings(page, srv.baseURL);

      await page.getByTestId("hf-repo-input").fill("org/dl-repo");
      await page.getByTestId("hf-inspect-btn").click();
      await expect(page.getByTestId("hf-download-btn-qwen3-4b-Q4_K_M.gguf")).toBeVisible();

      await page.getByTestId("hf-download-btn-qwen3-4b-Q4_K_M.gguf").click();

      // Appears in downloads list and completes atomically
      await expect(page.getByTestId("model-download-item-qwen3-4b-Q4_K_M.gguf")).toBeVisible();
      await expect(page.getByTestId("local-model-row-qwen3-4b-Q4_K_M.gguf")).toBeVisible({
        timeout: 10_000,
      });

      const finalPath = path.join(modelsDir, "qwen3-4b-Q4_K_M.gguf");
      const partPath = path.join(modelsDir, "qwen3-4b-Q4_K_M.gguf.part");
      expect(fs.existsSync(finalPath)).toBe(true);
      expect(fs.statSync(finalPath).size).toBe(64 * 1024);
      expect(fs.existsSync(partPath)).toBe(false);

      // Re-triggering an already-present file does not duplicate the download
      const redownload = await page.request.post(`${srv.baseURL}/api/auto-tag/hf/download`, {
        data: { repo: "org/dl-repo", filename: "qwen3-4b-Q4_K_M.gguf" },
      });
      expect(redownload.status()).toBe(202);
      const redownloadBody = (await redownload.json()) as {
        alreadyExists: boolean;
        download: { status: string };
      };
      expect(redownloadBody.alreadyExists).toBe(true);
      expect(redownloadBody.download.status).toBe("completed");
      expect(fs.statSync(finalPath).size).toBe(64 * 1024);
      expect(fs.existsSync(partPath)).toBe(false);

      // Assign to LLM and verify /v1/models refresh
      await page.getByTestId("local-model-assign-llm-qwen3-4b-Q4_K_M.gguf").click();
      await expect(page.getByTestId("path-ia-llm-model")).toHaveValue("qwen3-4b-Q4_K_M.gguf");
      await expect(page.getByTestId("path-ia-llm-model-option").first()).toHaveText(
        "qwen3-4b-Q4_K_M.gguf"
      );
    } finally {
      await srv.stop();
      await sidecar.close();
      await hf.close();
      fs.rmSync(modelsDir, { recursive: true, force: true });
    }
  });

  test("T3: hf-download-cancel-cleanup — cancels active download and removes .part file", async ({
    page,
  }, testInfo) => {
    const modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-models-t3-"));
    const hf = await startMockHfServer({ slowChunkDelayMs: 15_000 });
    const srv = await startExtraWorkerServer(3500 + testInfo.workerIndex, {
      PATH_HF_BASE_URL: hf.baseUrl,
      PATH_MODELS_DIR: modelsDir,
    });

    try {
      await page.request.delete(`${srv.baseURL}/api/auto-tag/config`);
      await openAiSettings(page, srv.baseURL);

      await page.getByTestId("hf-repo-input").fill("org/slow-repo");
      await page.getByTestId("hf-inspect-btn").click();
      await page.getByTestId("hf-download-btn-slow-model.gguf").click();

      const cancelBtn = page.getByTestId("model-download-cancel-slow-model.gguf");
      await expect(cancelBtn).toBeVisible();
      await cancelBtn.click();

      await expect(page.getByTestId("model-download-status-slow-model.gguf")).toContainText(
        /cancel/i
      );
      await expect(page.getByTestId("local-model-row-slow-model.gguf")).toHaveCount(0);
      expect(fs.existsSync(path.join(modelsDir, "slow-model.gguf"))).toBe(false);
      expect(fs.existsSync(path.join(modelsDir, "slow-model.gguf.part"))).toBe(false);
    } finally {
      await srv.stop();
      await hf.close();
      fs.rmSync(modelsDir, { recursive: true, force: true });
    }
  });

  test("T4: local-models-list-and-delete — lists and deletes local .gguf and rejects invalid paths", async ({
    page,
  }, testInfo) => {
    const modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-models-t4-"));
    fs.writeFileSync(path.join(modelsDir, "local-a.gguf"), Buffer.alloc(1024, 0x02));
    fs.writeFileSync(path.join(modelsDir, "local-b.gguf"), Buffer.alloc(2048, 0x03));

    const srv = await startExtraWorkerServer(3510 + testInfo.workerIndex, {
      PATH_MODELS_DIR: modelsDir,
    });

    try {
      await page.request.delete(`${srv.baseURL}/api/auto-tag/config`);
      await openAiSettings(page, srv.baseURL);

      await expect(page.getByTestId("local-model-row-local-a.gguf")).toBeVisible();
      await expect(page.getByTestId("local-model-row-local-b.gguf")).toBeVisible();

      await page.getByTestId("local-model-delete-local-a.gguf").click();
      await expect(page.getByTestId("local-model-row-local-a.gguf")).toHaveCount(0);
      await expect(page.getByTestId("local-model-row-local-b.gguf")).toBeVisible();
      expect(fs.existsSync(path.join(modelsDir, "local-a.gguf"))).toBe(false);
      expect(fs.existsSync(path.join(modelsDir, "local-b.gguf"))).toBe(true);

      // Path traversal and missing file checks
      const traversalRes = await page.request.delete(
        `${srv.baseURL}/api/auto-tag/local-models?filename=${encodeURIComponent("../secret.gguf")}`
      );
      expect(traversalRes.status()).toBe(400);

      const nonGgufRes = await page.request.delete(
        `${srv.baseURL}/api/auto-tag/local-models?filename=${encodeURIComponent("notes.txt")}`
      );
      expect(nonGgufRes.status()).toBe(400);

      const missingRes = await page.request.delete(
        `${srv.baseURL}/api/auto-tag/local-models?filename=${encodeURIComponent("does-not-exist.gguf")}`
      );
      expect(missingRes.status()).toBe(404);
    } finally {
      await srv.stop();
      fs.rmSync(modelsDir, { recursive: true, force: true });
    }
  });

  test("T5: hf-download-ui-configured-endpoint — downloads via UI-configured hfBaseUrl after server restart", async ({
    page,
  }, testInfo) => {
    const modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-models-t5-"));
    const hf = await startMockHfServer();
    const port = 3520 + testInfo.workerIndex;

    // 1. Configure hfBaseUrl via the API (no PATH_HF_* in the environment)
    const first = await startExtraWorkerServer(port, {
      PATH_MODELS_DIR: modelsDir,
      PATH_HF_BASE_URL: "",
      PATH_HF_TOKEN: "",
    });
    try {
      const patchRes = await fetch(`${first.baseURL}/api/auto-tag/config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hfBaseUrl: hf.baseUrl }),
      });
      expect(patchRes.status).toBe(200);
      const cfg = (await patchRes.json()) as { hfBaseUrl: string };
      expect(cfg.hfBaseUrl).toBe(hf.baseUrl);
    } finally {
      await first.stop();
    }

    // 2. Restart the server: the first download request must load the DB
    //    override before resolving the HF endpoint.
    const second = await startExtraWorkerServer(port, {
      PATH_MODELS_DIR: modelsDir,
      PATH_HF_BASE_URL: "",
      PATH_HF_TOKEN: "",
    });
    try {
      const dlRes = await page.request.post(`${second.baseURL}/api/auto-tag/hf/download`, {
        data: { repo: "org/dl-repo", filename: "qwen3-4b-Q4_K_M.gguf" },
      });
      expect(dlRes.status()).toBe(202);

      await expect
        .poll(
          () => {
            const res = fs.existsSync(path.join(modelsDir, "qwen3-4b-Q4_K_M.gguf"))
              ? fs.statSync(path.join(modelsDir, "qwen3-4b-Q4_K_M.gguf")).size
              : 0;
            return res;
          },
          { timeout: 10_000 }
        )
        .toBe(64 * 1024);
      expect(fs.existsSync(path.join(modelsDir, "qwen3-4b-Q4_K_M.gguf.part"))).toBe(false);
    } finally {
      await second.stop();
      await hf.close();
      fs.rmSync(modelsDir, { recursive: true, force: true });
    }
  });
});
