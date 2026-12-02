import { randomUUID } from "crypto";
import { createReadStream } from "fs";
import { mkdir, readFile, stat, unlink, writeFile } from "fs/promises";
import path from "path";

const DEFAULT_MAX_MB = 25;

/**
 * MIME types allowed to render inline in the browser.
 * SVG, HTML, scripts and unknown binaries are forced to download as attachments
 * to prevent stored XSS.
 */
const SAFE_INLINE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
]);

export function getAttachmentsDir(): string {
  const configured = process.env.ATTACHMENTS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), "data/uploads");
}

export function getMaxAttachmentBytes(): number {
  const raw = process.env.MAX_ATTACHMENT_SIZE_MB?.trim();
  const parsed = raw ? Number(raw) : DEFAULT_MAX_MB;
  const mb = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_MB;
  return Math.floor(mb * 1024 * 1024);
}

export function getMaxAttachmentMb(): number {
  const raw = process.env.MAX_ATTACHMENT_SIZE_MB?.trim();
  const parsed = raw ? Number(raw) : DEFAULT_MAX_MB;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_MB;
}

/**
 * Generates an opaque, path-traversal-safe storage key preserving only a safe
 * alphanumeric extension if present.
 */
export function generateStorageKey(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const safeExt = /^\.[a-z0-9]{1,10}$/.test(ext) ? ext : "";
  return `${randomUUID()}${safeExt}`;
}

export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename || "attachment")
    .replace(/[\r\n\0"\\/]+/g, "_")
    .trim();
  return base || "attachment";
}

export function resolveStoragePath(storageKey: string): string {
  const dir = getAttachmentsDir();
  const safeKey = path.basename(storageKey);
  if (!safeKey || safeKey !== storageKey || safeKey.includes("..")) {
    throw new Error("Invalid attachment storageKey");
  }
  return path.join(dir, safeKey);
}

export async function writeAttachmentFile(storageKey: string, data: Buffer): Promise<void> {
  const dir = getAttachmentsDir();
  await mkdir(dir, { recursive: true });
  const target = resolveStoragePath(storageKey);
  await writeFile(target, data);
}

export async function readAttachmentFile(storageKey: string): Promise<Buffer> {
  const target = resolveStoragePath(storageKey);
  return readFile(target);
}

export async function attachmentFileExists(storageKey: string): Promise<boolean> {
  try {
    const s = await stat(resolveStoragePath(storageKey));
    return s.isFile();
  } catch {
    return false;
  }
}

export function openAttachmentReadStream(storageKey: string) {
  return createReadStream(resolveStoragePath(storageKey));
}

export async function deleteAttachmentFile(storageKey: string): Promise<void> {
  try {
    await unlink(resolveStoragePath(storageKey));
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") throw err;
  }
}

export async function deleteAttachmentFiles(storageKeys: string[]): Promise<void> {
  await Promise.all(storageKeys.map((key) => deleteAttachmentFile(key)));
}

export function isSafeInlineMime(mimeType: string): boolean {
  const normalized = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  return SAFE_INLINE_MIMES.has(normalized);
}

export function buildContentDisposition(filename: string, mimeType: string): string {
  const safe = sanitizeFilename(filename);
  const disposition = isSafeInlineMime(mimeType) ? "inline" : "attachment";
  const encoded = encodeURIComponent(safe);
  return `${disposition}; filename="${safe}"; filename*=UTF-8''${encoded}`;
}
