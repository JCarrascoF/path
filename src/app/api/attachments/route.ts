import { prisma } from "@/lib/prisma";
import {
  deleteAttachmentFile,
  generateStorageKey,
  getMaxAttachmentBytes,
  getMaxAttachmentMb,
  sanitizeFilename,
  writeAttachmentFile,
} from "@/lib/attachments";
import { isAttachmentEntityType, serializeAttachment } from "@/lib/attachments-db";
import { ensureAutoTagConfigLoaded } from "@/lib/decisionModel";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const entityType = searchParams.get("entityType");
  const entityId = searchParams.get("entityId")?.trim();

  if (!isAttachmentEntityType(entityType) || !entityId) {
    return Response.json(
      { error: "entityType (haze|document|card) and entityId are required" },
      { status: 400 }
    );
  }

  const where =
    entityType === "haze"
      ? { hazeId: entityId }
      : entityType === "document"
        ? { documentId: entityId }
        : { cardId: entityId };

  const rows = await prisma.attachment.findMany({
    where,
    orderBy: { createdAt: "asc" },
  });

  return Response.json({ attachments: rows.map(serializeAttachment) });
}

export async function POST(req: Request) {
  await ensureAutoTagConfigLoaded();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Expected multipart/form-data" }, { status: 400 });
  }

  const file = form.get("file");
  const entityType = form.get("entityType");
  const entityIdRaw = form.get("entityId");
  const entityId = typeof entityIdRaw === "string" ? entityIdRaw.trim() : "";

  if (!(file instanceof File)) {
    return Response.json({ error: "file is required" }, { status: 400 });
  }
  if (!isAttachmentEntityType(entityType) || !entityId) {
    return Response.json(
      { error: "entityType (haze|document|card) and entityId are required" },
      { status: 400 }
    );
  }

  const maxBytes = getMaxAttachmentBytes();
  if (file.size > maxBytes) {
    return Response.json(
      { error: `File exceeds maximum allowed size (${getMaxAttachmentMb()} MB)` },
      { status: 413 }
    );
  }

  if (entityType === "haze") {
    const exists = await prisma.haze.findUnique({ where: { id: entityId }, select: { id: true } });
    if (!exists) return Response.json({ error: "Haze not found" }, { status: 404 });
  } else if (entityType === "document") {
    const exists = await prisma.document.findUnique({ where: { id: entityId }, select: { id: true } });
    if (!exists) return Response.json({ error: "Document not found" }, { status: 404 });
  } else {
    const exists = await prisma.card.findUnique({ where: { id: entityId }, select: { id: true } });
    if (!exists) return Response.json({ error: "Card not found" }, { status: 404 });
  }

  const filename = sanitizeFilename(file.name);
  const mimeType = file.type?.trim() || "application/octet-stream";
  const storageKey = generateStorageKey(filename);
  const buffer = Buffer.from(await file.arrayBuffer());

  if (buffer.byteLength > maxBytes) {
    return Response.json(
      { error: `File exceeds maximum allowed size (${getMaxAttachmentMb()} MB)` },
      { status: 413 }
    );
  }

  await writeAttachmentFile(storageKey, buffer);

  try {
    const created = await prisma.attachment.create({
      data: {
        filename,
        mimeType,
        size: buffer.byteLength,
        storageKey,
        hazeId: entityType === "haze" ? entityId : null,
        documentId: entityType === "document" ? entityId : null,
        cardId: entityType === "card" ? entityId : null,
      },
    });
    return Response.json(serializeAttachment(created), { status: 201 });
  } catch (err) {
    await deleteAttachmentFile(storageKey).catch(() => {});
    throw err;
  }
}
