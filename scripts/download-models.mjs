#!/usr/bin/env node
/**
 * Downloads GGUF model files specified via JEV_HF_REPO / LLM_HF_REPO
 * (format: `<org>/<repo>:<quant_or_filename>`) into MODELS_DIR (/models).
 * Skips files that already exist on disk.
 */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const MODELS_DIR = process.env.MODELS_DIR || "/models";
const HF_TOKEN = process.env.HF_TOKEN || "";

function authHeaders() {
  return HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : {};
}

async function resolveGgufFilename(spec) {
  const [repo, selectorRaw] = spec.split(":");
  const selector = (selectorRaw || "Q4_K_M").trim();
  const apiUrl = `https://huggingface.co/api/models/${repo}`;
  const res = await fetch(apiUrl, { headers: authHeaders() });
  if (!res.ok) {
    throw new Error(`Hugging Face API ${res.status} for ${repo}`);
  }
  const data = await res.json();
  const siblings = Array.isArray(data.siblings) ? data.siblings : [];
  const ggufs = siblings
    .map((s) => s.rfilename)
    .filter((name) => typeof name === "string" && name.toLowerCase().endsWith(".gguf"));

  if (ggufs.length === 0) {
    throw new Error(`No .gguf files found in ${repo}`);
  }

  const exact = ggufs.find((f) => path.basename(f).toLowerCase() === selector.toLowerCase());
  if (exact) return { repo, filename: exact };

  const byQuant = ggufs.find((f) => f.toLowerCase().includes(selector.toLowerCase()));
  if (byQuant) return { repo, filename: byQuant };

  throw new Error(`No .gguf matching "${selector}" in ${repo} (found: ${ggufs.join(", ")})`);
}

async function ensureModel(spec) {
  const trimmed = (spec || "").trim();
  if (!trimmed) return;

  const { repo, filename } = await resolveGgufFilename(trimmed);
  const localName = path.basename(filename);
  const targetPath = path.join(MODELS_DIR, localName);

  if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
    console.log(`[ai-init] already present: ${localName}`);
    return;
  }

  fs.mkdirSync(MODELS_DIR, { recursive: true });
  const tempPath = `${targetPath}.part`;
  const url = `https://huggingface.co/${repo}/resolve/main/${filename}`;
  console.log(`[ai-init] downloading ${repo}/${filename} -> ${targetPath}`);

  const res = await fetch(url, { headers: authHeaders(), redirect: "follow" });
  if (!res.ok || !res.body) {
    throw new Error(`Download failed (${res.status}) for ${url}`);
  }

  const totalBytes = Number(res.headers.get("content-length") || 0);
  let downloaded = 0;
  let lastLog = 0;
  const reader = res.body.getReader();
  const out = fs.createWriteStream(tempPath);

  await pipeline(
    new Readable({
      async read() {
        try {
          const { done, value } = await reader.read();
          if (done) {
            this.push(null);
            return;
          }
          downloaded += value.byteLength;
          const now = Date.now();
          if (now - lastLog >= 2000) {
            lastLog = now;
            const mb = (downloaded / 1048576).toFixed(0);
            if (totalBytes > 0) {
              const totalMb = (totalBytes / 1048576).toFixed(0);
              const pct = ((downloaded / totalBytes) * 100).toFixed(1);
              console.log(`[ai-init] ${localName}: ${pct}% (${mb} / ${totalMb} MB)`);
            } else {
              console.log(`[ai-init] ${localName}: ${mb} MB`);
            }
          }
          this.push(value);
        } catch (err) {
          this.destroy(err);
        }
      },
    }),
    out
  );
  fs.renameSync(tempPath, targetPath);
  console.log(`[ai-init] ready: ${localName}`);
}

const specs = [process.env.JEV_HF_REPO, process.env.LLM_HF_REPO].filter(Boolean);
for (const spec of specs) {
  await ensureModel(spec);
}
