import JSZip from "jszip";
import { NextResponse } from "next/server";
import { attachmentFileExists, deleteAttachmentFile, writeAttachmentFile } from "@/lib/attachments";
import {
  ImportValidationError,
  importMergeData,
  validateImportPayload,
} from "@/lib/data-portability";
import { prisma } from "@/lib/prisma";

function isZipBuffer(buf: Buffer, contentType: string): boolean {
  if (contentType.includes("zip")) return true;
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

export async function POST(req: Request) {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  let rawBytes: Buffer;
  try {
    rawBytes = Buffer.from(await req.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (isZipBuffer(rawBytes, contentType)) {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(rawBytes);
    } catch {
      return NextResponse.json({ error: "Invalid ZIP archive" }, { status: 400 });
    }

    const dataEntry = zip.file("data.json");
    if (!dataEntry) {
      return NextResponse.json({ error: "Invalid ZIP archive: missing data.json" }, { status: 400 });
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(await dataEntry.async("string"));
    } catch {
      return NextResponse.json({ error: "Invalid data.json in ZIP archive" }, { status: 400 });
    }

    try {
      const payload = validateImportPayload(rawJson);
      const attachments = payload.data.attachments ?? [];

      // Verify all referenced binaries exist in the archive before writing to DB
      const binaries = new Map<string, Buffer>();
      for (const att of attachments) {
        const entry = zip.file(`attachments/${att.storageKey}`);
        if (!entry) {
          return NextResponse.json(
            { error: `Missing attachment binary in ZIP: ${att.storageKey}` },
            { status: 400 }
          );
        }
        binaries.set(att.storageKey, await entry.async("nodebuffer"));
      }

      // Write binaries before the DB transaction; roll back on any failure
      const writtenKeys: string[] = [];
      try {
        for (const att of attachments) {
          const buf = binaries.get(att.storageKey);
          if (buf && !(await attachmentFileExists(att.storageKey))) {
            await writeAttachmentFile(att.storageKey, buf);
            writtenKeys.push(att.storageKey);
          }
        }
      } catch (err) {
        await Promise.all(writtenKeys.map((k) => deleteAttachmentFile(k).catch(() => {})));
        const message = err instanceof Error ? err.message : "Failed to write attachment binaries";
        return NextResponse.json({ error: message }, { status: 500 });
      }

      try {
        const summary = await importMergeData(prisma, payload);
        // Remove files for attachments that were skipped (no row created)
        for (const key of writtenKeys) {
          const row = await prisma.attachment.findUnique({
            where: { storageKey: key },
            select: { id: true },
          });
          if (!row) await deleteAttachmentFile(key).catch(() => {});
        }
        return NextResponse.json({ ok: true, summary }, { status: 200 });
      } catch (err) {
        await Promise.all(writtenKeys.map((k) => deleteAttachmentFile(k).catch(() => {})));
        if (err instanceof ImportValidationError) {
          return NextResponse.json({ error: err.message }, { status: 400 });
        }
        const message = err instanceof Error ? err.message : "Failed to import data";
        return NextResponse.json({ error: message }, { status: 500 });
      }
    } catch (err) {
      if (err instanceof ImportValidationError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      const message = err instanceof Error ? err.message : "Failed to import data";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  let raw: unknown;
  try {
    raw = JSON.parse(rawBytes.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    const payload = validateImportPayload(raw);
    const summary = await importMergeData(prisma, payload);
    return NextResponse.json({ ok: true, summary }, { status: 200 });
  } catch (err) {
    if (err instanceof ImportValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to import data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
