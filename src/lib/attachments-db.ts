import { prisma } from "@/lib/prisma";
import { deleteAttachmentFiles } from "@/lib/attachments";

export type AttachmentEntityType = "haze" | "document" | "card";

export type AttachmentDTO = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url: string;
  hazeId: string | null;
  documentId: string | null;
  cardId: string | null;
  createdAt: string;
};

export function serializeAttachment(att: {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  hazeId: string | null;
  documentId: string | null;
  cardId: string | null;
  createdAt: Date;
}): AttachmentDTO {
  return {
    id: att.id,
    filename: att.filename,
    mimeType: att.mimeType,
    size: att.size,
    url: `/api/attachments/${att.id}`,
    hazeId: att.hazeId,
    documentId: att.documentId,
    cardId: att.cardId,
    createdAt: att.createdAt.toISOString(),
  };
}

export function isAttachmentEntityType(v: unknown): v is AttachmentEntityType {
  return v === "haze" || v === "document" || v === "card";
}

export async function findDocumentSubtreeStorageKeys(rootDocId: string): Promise<string[]> {
  const ids: string[] = [rootDocId];
  let frontier: string[] = [rootDocId];
  while (frontier.length > 0) {
    const children = await prisma.document.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true },
    });
    frontier = children.map((c) => c.id);
    ids.push(...frontier);
  }
  const atts = await prisma.attachment.findMany({
    where: { documentId: { in: ids } },
    select: { storageKey: true },
  });
  return atts.map((a) => a.storageKey);
}

export async function cleanupStorageKeysBestEffort(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await deleteAttachmentFiles(keys);
  } catch (err) {
    console.error("Failed to delete attachment files from disk:", err);
  }
}
