import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { ensureWorkerDatabase, resetDatabase } from "./db";

type WorkerServer = {
  baseURL: string;
  port: number;
  databaseUrl: string;
};

type ExtraServer = {
  baseURL: string;
  port: number;
  stop: () => Promise<void>;
};

/**
 * Spawns an additional standalone `server.js` instance against the worker
 * database with extra environment variables (e.g. `PATH_MCP_TOKEN`).
 * Centralizes the spawn/wait/stop lifecycle so e2e suites do not duplicate
 * it.
 */
export async function startExtraWorkerServer(port: number, extraEnv?: Record<string, string>): Promise<ExtraServer> {
  const baseURL = `http://localhost:${port}`;
  const serverPath = standaloneServerPath();

  const child = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || ".next-test",
      PORT: String(port),
      ...extraEnv,
    },
    stdio: "pipe",
  });

  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });
  child.stdout?.on("data", (chunk: Buffer) => {
    process.stderr.write(`[worker-server:${port}] ${chunk}`);
  });

  try {
    await waitForServer(baseURL, child);
  } catch (err) {
    child.kill("SIGKILL");
    throw new Error(`${(err as Error).message}\n${stderr}`);
  }

  return {
    baseURL,
    port,
    stop: async () => {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 3000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

function standaloneServerPath(): string {
  return path.join(
    process.cwd(),
    process.env.NEXT_DIST_DIR || ".next-test",
    "standalone",
    "server.js"
  );
}

async function waitForServer(url: string, child: ChildProcess, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`standalone server exited early with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(`${url}/api/projects`);
      if (res.ok) return;
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for worker server at ${url}`);
}

export const test = base.extend<
  { _resetDatabase: void },
  { _workerServer: WorkerServer }
>({
  _workerServer: [
    async ({}, use, workerInfo) => {
      const databaseUrl = await ensureWorkerDatabase(workerInfo.workerIndex);
      // Set DATABASE_URL in this worker process so tests, helpers, and spawned
      // child processes (e.g. CLI scripts, pg Pool) all target the worker DB.
      process.env.DATABASE_URL = databaseUrl;

      const port = 3100 + workerInfo.workerIndex;
      const baseURL = `http://localhost:${port}`;
      process.env.BASE_URL = baseURL;
      const attachmentsDir = path.join(
        os.tmpdir(),
        "path-pw-uploads",
        String(workerInfo.workerIndex)
      );
      process.env.ATTACHMENTS_DIR = attachmentsDir;
      const serverPath = standaloneServerPath();

      const child = spawn(process.execPath, [serverPath], {
        env: {
          ...process.env,
          NEXT_DIST_DIR: process.env.NEXT_DIST_DIR || ".next-test",
          DATABASE_URL: databaseUrl,
          ATTACHMENTS_DIR: attachmentsDir,
          PORT: String(port),
        },
        stdio: "pipe",
      });

      let stderr = "";
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.stdout?.on("data", (chunk: Buffer) => {
        process.stderr.write(`[worker-server:${port}] ${chunk}`);
      });

      try {
        await waitForServer(baseURL, child);
      } catch (err) {
        child.kill("SIGKILL");
        throw new Error(`${(err as Error).message}\n${stderr}`);
      }

      try {
        await use({ baseURL, port, databaseUrl });
      } finally {
        child.kill("SIGTERM");
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            child.kill("SIGKILL");
            resolve();
          }, 3000);
          child.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
    },
    { scope: "worker", auto: true },
  ],

  baseURL: async ({ _workerServer }, use) => {
    await use(_workerServer.baseURL);
  },

  _resetDatabase: [
    async ({ _workerServer }, use) => {
      await resetDatabase(_workerServer.databaseUrl);
      await use();
    },
    { auto: true },
  ],
});

export { expect };
export type { Page };
