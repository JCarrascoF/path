import { Readable } from "stream";
import { prisma } from "@/lib/prisma";
import {
  attachmentFileExists,
  buildContentDisposition,
  deleteAttachmentFile,
  openAttachmentReadStream,
} from "@/lib/attachments";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const att = await prisma.attachment.findUnique({ where: { id } });
  if (!att) {
    return Response.json({ error: "Attachment not found" }, { status: 404 });
  }

  if (!(await attachmentFileExists(att.storageKey))) {
    return Response.json({ error: "Attachment file missing" }, { status: 404 });
  }

  const stream = openAttachmentReadStream(att.storageKey);
  const webStream = Readable.toWeb(stream) as ReadableStream;

  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": att.mimeType || "application/octet-stream",
      "Content-Length": String(att.size),
      "Content-Disposition": buildContentDisposition(att.filename, att.mimeType),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const att = await prisma.attachment.findUnique({ where: { id } });
  if (!att) {
    return Response.json({ error: "Attachment not found" }, { status: 404 });
  }

  await prisma.attachment.delete({ where: { id: att.id } });
  await deleteAttachmentFile(att.storageKey);

  return Response.json({ ok: true });
}
