import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getModelDownloads, startHfDownload } from "@/lib/aiModels";
import type { ModelDownloadRecord } from "@/lib/api";

const FILENAME = "unit-progress.gguf";
const PAYLOAD = Buffer.alloc(64 * 1024, 7);

function startMockHf(): Promise<{
  url: string;
  hits: number;
  close: () => Promise<void>;
}> {
  const state = { hits: 0 };
  const server = http.createServer((req, res) => {
    if (req.url === `/org/dl-repo/resolve/main/${FILENAME}`) {
      state.hits += 1;
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(PAYLOAD.length),
      });
      const half = PAYLOAD.subarray(0, PAYLOAD.length / 2);
      const rest = PAYLOAD.subarray(PAYLOAD.length / 2);
      res.write(half);
      setTimeout(() => {
        if (!res.destroyed) {
          res.end(rest);
        }
      }, 500);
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
        get hits() {
          return state.hits;
        },
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

async function waitForDownload(
  predicate: (rec: ModelDownloadRecord) => boolean,
  timeoutMs: number
): Promise<ModelDownloadRecord> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const rec = getModelDownloads().find((d) => d.basename === FILENAME);
    if (rec && predicate(rec)) return rec;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`No download record matched the predicate within ${timeoutMs}ms`);
}

describe("aiModels local downloads", () => {
  let modelsDir: string;
  let mock: Awaited<ReturnType<typeof startMockHf>>;

  beforeEach(async () => {
    modelsDir = fs.mkdtempSync(path.join(os.tmpdir(), "path-unit-models-"));
    process.env.PATH_MODELS_DIR = modelsDir;
    mock = await startMockHf();
    process.env.PATH_HF_BASE_URL = mock.url;
  });

  afterEach(async () => {
    await mock.close();
    delete process.env.PATH_MODELS_DIR;
    delete process.env.PATH_HF_BASE_URL;
  });

  it("emits live progress while streaming and completes atomically", async () => {
    const started = startHfDownload("org/dl-repo", FILENAME);
    expect(started.ok).toBe(true);

    const mid = await waitForDownload(
      (d) =>
        d.status === "downloading" &&
        d.downloadedBytes > 0 &&
        d.percent != null &&
        d.percent < 100,
      5_000
    );
    expect(mid.percent).toBeGreaterThan(0);

    const done = await waitForDownload((d) => d.status === "completed", 10_000);
    expect(done.percent).toBe(100);
    expect(done.downloadedBytes).toBe(PAYLOAD.length);

    const finalPath = path.join(modelsDir, FILENAME);
    expect(fs.statSync(finalPath).size).toBe(PAYLOAD.length);
    expect(fs.existsSync(path.join(modelsDir, `${FILENAME}.part`))).toBe(false);
  });

  it("does not re-download an already-present file", async () => {
    fs.writeFileSync(path.join(modelsDir, FILENAME), PAYLOAD);

    const result = startHfDownload("org/dl-repo", FILENAME);
    if (!result.ok) throw new Error(result.error);
    expect(result.alreadyExists).toBe(true);
    expect(result.download.status).toBe("completed");
    expect(mock.hits).toBe(0);
    expect(fs.existsSync(path.join(modelsDir, `${FILENAME}.part`))).toBe(false);
  });
});
