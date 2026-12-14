import fs from "node:fs";
import path from "node:path";

export type ModelDownloadStatus = "queued" | "downloading" | "completed" | "cancelled" | "error";

export type ModelDownloadRecord = {
  id: string;
  repo: string;
  filename: string;
  basename: string;
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  status: ModelDownloadStatus;
  error?: string;
  updatedAt: string;
};

export type HfInspectedFile = {
  filename: string;
  basename: string;
  sizeBytes: number | null;
  alreadyDownloaded: boolean;
};

export type LocalModelFile = {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
};

type DownloadEntry = {
  record: ModelDownloadRecord;
  controller: AbortController | null;
};

const globalForAiModels = globalThis as unknown as {
  __pathModelDownloads?: Map<string, DownloadEntry>;
  __pathModelDownloadListeners?: Set<() => void>;
};

function getDownloadsMap(): Map<string, DownloadEntry> {
  if (!globalForAiModels.__pathModelDownloads) {
    globalForAiModels.__pathModelDownloads = new Map();
  }
  return globalForAiModels.__pathModelDownloads;
}

function getDownloadListeners(): Set<() => void> {
  if (!globalForAiModels.__pathModelDownloadListeners) {
    globalForAiModels.__pathModelDownloadListeners = new Set();
  }
  return globalForAiModels.__pathModelDownloadListeners;
}

function notifyDownloadListeners(): void {
  for (const listener of getDownloadListeners()) {
    try {
      listener();
    } catch {
      // Never break download stream on listener error.
    }
  }
}

export function subscribeModelDownloads(listener: () => void): () => void {
  const listeners = getDownloadListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getModelsDir(): string {
  return process.env.PATH_MODELS_DIR?.trim() || "/models";
}

function getHfBaseUrl(): string {
  return (process.env.PATH_HF_BASE_URL?.trim() || "https://huggingface.co").replace(/\/+$/, "");
}

function getHfToken(): string {
  return process.env.PATH_HF_TOKEN?.trim() || "";
}

function hfAuthHeaders(): Record<string, string> {
  const token = getHfToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const REPO_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

export function parseHfRepoInput(
  raw: unknown
): { ok: true; repo: string; selector?: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Repository identifier must be a string." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Repository identifier is required (format: <org>/<repo>)." };
  }
  if (trimmed.includes("..") || trimmed.includes("\\") || /\s/.test(trimmed)) {
    return { ok: false, error: "Invalid repository identifier format." };
  }

  const colonIdx = trimmed.indexOf(":");
  const repoPart = colonIdx >= 0 ? trimmed.slice(0, colonIdx) : trimmed;
  const selectorPart = colonIdx >= 0 ? trimmed.slice(colonIdx + 1).trim() : undefined;

  const segments = repoPart.split("/");
  if (segments.length !== 2) {
    return { ok: false, error: "Repository must use <org>/<repo> format." };
  }
  const [org, name] = segments;
  if (
    !org ||
    !name ||
    org === "." ||
    org === ".." ||
    name === "." ||
    name === ".." ||
    !REPO_SEGMENT_RE.test(org) ||
    !REPO_SEGMENT_RE.test(name)
  ) {
    return { ok: false, error: "Repository contains invalid characters." };
  }

  return {
    ok: true,
    repo: `${org}/${name}`,
    ...(selectorPart ? { selector: selectorPart } : {}),
  };
}

export function validateGgufFilename(
  raw: unknown,
  opts: { allowSubpath?: boolean } = {}
): { ok: true; repoPath: string; basename: string } | { ok: false; error: string } {
  if (typeof raw !== "string") {
    return { ok: false, error: "Filename must be a string." };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("\\") || trimmed.includes("..")) {
    return { ok: false, error: "Invalid filename." };
  }
  if (trimmed.startsWith("/")) {
    return { ok: false, error: "Invalid filename." };
  }

  if (!opts.allowSubpath && trimmed.includes("/")) {
    return { ok: false, error: "Filename must not contain directory separators." };
  }

  const basename = path.posix.basename(trimmed);
  if (
    !basename ||
    basename === "." ||
    basename === ".." ||
    basename.startsWith(".") ||
    !basename.toLowerCase().endsWith(".gguf")
  ) {
    return { ok: false, error: "Filename must be a valid .gguf file." };
  }

  return { ok: true, repoPath: trimmed, basename };
}

function isFilePresentNonEmpty(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

export async function inspectHfRepo(rawRepo: unknown): Promise<
  | {
      ok: true;
      repo: string;
      selector?: string;
      files: HfInspectedFile[];
      warning: string | null;
    }
  | { ok: false; status: number; error: string }
> {
  const parsed = parseHfRepoInput(rawRepo);
  if (!parsed.ok) {
    return { ok: false, status: 400, error: parsed.error };
  }

  const { repo, selector } = parsed;
  const apiUrl = `${getHfBaseUrl()}/api/models/${repo}?blobs=true`;

  let res: Response;
  try {
    res = await fetch(apiUrl, {
      headers: hfAuthHeaders(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 502, error: `Failed to reach Hugging Face: ${msg}` };
  }

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: res.status,
        error: `Access denied for "${repo}". Configure PATH_HF_TOKEN if this repository is private or gated.`,
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        status: 404,
        error: `Hugging Face repository "${repo}" was not found.`,
      };
    }
    return {
      ok: false,
      status: 502,
      error: `Hugging Face API returned HTTP ${res.status}.`,
    };
  }

  let data: { siblings?: Array<{ rfilename?: unknown; size?: unknown; lfs?: { size?: unknown } }> };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    return { ok: false, status: 502, error: "Invalid JSON response from Hugging Face API." };
  }

  const modelsDir = getModelsDir();
  const siblings = Array.isArray(data.siblings) ? data.siblings : [];
  const files: HfInspectedFile[] = siblings
    .filter(
      (s): s is { rfilename: string; size?: unknown; lfs?: { size?: unknown } } =>
        typeof s?.rfilename === "string" && s.rfilename.toLowerCase().endsWith(".gguf")
    )
    .map((s) => {
      const basename = path.posix.basename(s.rfilename);
      const sizeBytes =
        typeof s.size === "number" && Number.isFinite(s.size)
          ? s.size
          : typeof s.lfs?.size === "number" && Number.isFinite(s.lfs.size)
            ? s.lfs.size
            : null;
      return {
        filename: s.rfilename,
        basename,
        sizeBytes,
        alreadyDownloaded: isFilePresentNonEmpty(path.join(modelsDir, basename)),
      };
    })
    .sort((a, b) => a.basename.localeCompare(b.basename, undefined, { sensitivity: "base" }));

  const warning =
    files.length === 0
      ? "No .gguf files found in this repository. Only GGUF models are compatible with local llama-server (MLX/safetensors are not supported)."
      : null;

  return {
    ok: true,
    repo,
    ...(selector ? { selector } : {}),
    files,
    warning,
  };
}

export function getModelDownloads(): ModelDownloadRecord[] {
  return Array.from(getDownloadsMap().values())
    .map((entry) => ({ ...entry.record }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function updateDownloadRecord(
  basename: string,
  patch: Partial<ModelDownloadRecord>,
  notify = true
): ModelDownloadRecord | null {
  const entry = getDownloadsMap().get(basename);
  if (!entry) return null;
  entry.record = {
    ...entry.record,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (notify) {
    notifyDownloadListeners();
  }
  return entry.record;
}

async function runBackgroundDownload(
  repo: string,
  repoPath: string,
  basename: string,
  controller: AbortController
): Promise<void> {
  const modelsDir = getModelsDir();
  const targetPath = path.join(modelsDir, basename);
  const tempPath = path.join(modelsDir, `${basename}.part`);
  let outStream: fs.WriteStream | null = null;

  try {
    fs.mkdirSync(modelsDir, { recursive: true });
    const encodedPath = repoPath.split("/").map(encodeURIComponent).join("/");
    const url = `${getHfBaseUrl()}/${repo}/resolve/main/${encodedPath}`;

    updateDownloadRecord(basename, { status: "downloading" }, true);

    const res = await fetch(url, {
      headers: hfAuthHeaders(),
      redirect: "follow",
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`Download failed (HTTP ${res.status})`);
    }

    const rawLength = Number(res.headers.get("content-length") || 0);
    const totalBytes = Number.isFinite(rawLength) && rawLength > 0 ? rawLength : null;
    updateDownloadRecord(basename, { totalBytes }, true);

    outStream = fs.createWriteStream(tempPath);
    const reader = res.body.getReader();
    let downloadedBytes = 0;
    let lastEmit = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (controller.signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      if (value && value.byteLength > 0) {
        await new Promise<void>((resolve, reject) => {
          outStream!.write(value, (err) => (err ? reject(err) : resolve()));
        });
        downloadedBytes += value.byteLength;

        const now = Date.now();
        if (now - lastEmit >= 150) {
          lastEmit = now;
          const percent =
            totalBytes && totalBytes > 0
              ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
              : null;
          updateDownloadRecord(basename, { downloadedBytes, totalBytes, percent }, true);
        }
      }
    }

    await new Promise<void>((resolve, reject) => {
      outStream!.end((err?: Error | null) => (err ? reject(err) : resolve()));
    });
    outStream = null;

    if (controller.signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    fs.renameSync(tempPath, targetPath);
    const finalSize = fs.statSync(targetPath).size;
    const entry = getDownloadsMap().get(basename);
    if (entry) entry.controller = null;

    updateDownloadRecord(
      basename,
      {
        status: "completed",
        downloadedBytes: finalSize,
        totalBytes: totalBytes ?? finalSize,
        percent: 100,
      },
      true
    );
  } catch (err) {
    if (outStream) {
      await new Promise<void>((resolve) => outStream!.close(() => resolve()));
    }
    try {
      fs.rmSync(tempPath, { force: true });
    } catch {
      // Ignore cleanup errors.
    }

    const entry = getDownloadsMap().get(basename);
    if (entry) entry.controller = null;

    const isAborted =
      controller.signal.aborted || (err instanceof Error && err.name === "AbortError");

    if (isAborted) {
      updateDownloadRecord(basename, { status: "cancelled" }, true);
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      updateDownloadRecord(basename, { status: "error", error: msg }, true);
    }
  }
}

export function startHfDownload(
  rawRepo: unknown,
  rawFilename: unknown
):
  | { ok: true; download: ModelDownloadRecord; alreadyExists?: boolean; alreadyActive?: boolean }
  | { ok: false; status: number; error: string } {
  const parsedRepo = parseHfRepoInput(rawRepo);
  if (!parsedRepo.ok) {
    return { ok: false, status: 400, error: parsedRepo.error };
  }
  const parsedFile = validateGgufFilename(rawFilename, { allowSubpath: true });
  if (!parsedFile.ok) {
    return { ok: false, status: 400, error: parsedFile.error };
  }

  const { repo } = parsedRepo;
  const { repoPath, basename } = parsedFile;
  const downloads = getDownloadsMap();
  const existing = downloads.get(basename);

  if (existing && (existing.record.status === "queued" || existing.record.status === "downloading")) {
    return { ok: true, alreadyActive: true, download: { ...existing.record } };
  }

  const targetPath = path.join(getModelsDir(), basename);
  if (isFilePresentNonEmpty(targetPath)) {
    const size = fs.statSync(targetPath).size;
    const record: ModelDownloadRecord = {
      id: basename,
      repo,
      filename: repoPath,
      basename,
      downloadedBytes: size,
      totalBytes: size,
      percent: 100,
      status: "completed",
      updatedAt: new Date().toISOString(),
    };
    downloads.set(basename, { record, controller: null });
    notifyDownloadListeners();
    return { ok: true, alreadyExists: true, download: { ...record } };
  }

  const controller = new AbortController();
  const record: ModelDownloadRecord = {
    id: basename,
    repo,
    filename: repoPath,
    basename,
    downloadedBytes: 0,
    totalBytes: null,
    percent: 0,
    status: "queued",
    updatedAt: new Date().toISOString(),
  };

  downloads.set(basename, { record, controller });
  notifyDownloadListeners();

  void runBackgroundDownload(repo, repoPath, basename, controller);

  return { ok: true, download: { ...record } };
}

export function cancelHfDownload(
  rawFilename: unknown
): { ok: true; download: ModelDownloadRecord } | { ok: false; status: number; error: string } {
  const parsedFile = validateGgufFilename(rawFilename, { allowSubpath: false });
  if (!parsedFile.ok) {
    return { ok: false, status: 400, error: parsedFile.error };
  }

  const { basename } = parsedFile;
  const entry = getDownloadsMap().get(basename);
  if (!entry || (entry.record.status !== "queued" && entry.record.status !== "downloading")) {
    return { ok: false, status: 404, error: `No active download found for "${basename}".` };
  }

  entry.controller?.abort();
  entry.controller = null;

  const tempPath = path.join(getModelsDir(), `${basename}.part`);
  try {
    fs.rmSync(tempPath, { force: true });
  } catch {
    // Ignore cleanup errors.
  }

  const updated = updateDownloadRecord(basename, { status: "cancelled" }, true);
  return { ok: true, download: updated! };
}

export function listLocalModels(): {
  modelsDir: string;
  models: LocalModelFile[];
  downloads: ModelDownloadRecord[];
} {
  const modelsDir = getModelsDir();
  const models: LocalModelFile[] = [];

  try {
    const entries = fs.readdirSync(modelsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!entry.name.toLowerCase().endsWith(".gguf")) continue;
      try {
        const stat = fs.statSync(path.join(modelsDir, entry.name));
        models.push({
          filename: entry.name,
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Skip file if removed concurrently.
      }
    }
    models.sort((a, b) => a.filename.localeCompare(b.filename, undefined, { sensitivity: "base" }));
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
      throw err;
    }
  }

  return {
    modelsDir,
    models,
    downloads: getModelDownloads(),
  };
}

export function deleteLocalModel(
  rawFilename: unknown
): { ok: true; deleted: string } | { ok: false; status: number; error: string } {
  const parsedFile = validateGgufFilename(rawFilename, { allowSubpath: false });
  if (!parsedFile.ok) {
    return { ok: false, status: 400, error: parsedFile.error };
  }

  const { basename } = parsedFile;
  const downloads = getDownloadsMap();
  const active = downloads.get(basename);
  if (active && (active.record.status === "queued" || active.record.status === "downloading")) {
    return {
      ok: false,
      status: 409,
      error: `Model "${basename}" is currently downloading. Cancel the download first.`,
    };
  }

  const targetPath = path.join(getModelsDir(), basename);
  if (!fs.existsSync(targetPath)) {
    return { ok: false, status: 404, error: `Model "${basename}" not found.` };
  }

  fs.unlinkSync(targetPath);
  if (downloads.has(basename)) {
    downloads.delete(basename);
    notifyDownloadListeners();
  }

  return { ok: true, deleted: basename };
}
