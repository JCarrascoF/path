import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const COMMENT_SELECT = { id: true, body: true, createdAt: true } as const;

/** Edita el comentario (card-detail.md R14). Texto plano, sin Markdown (R15). */
export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment) {
    return Response.json({ error: "Comment not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = (body as { body?: unknown })?.body;
  if (typeof text !== "string") {
    return Response.json({ error: "body must be a string" }, { status: 400 });
  }
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return Response.json({ error: "body must not be empty" }, { status: 400 });
  }

  const updated = await prisma.comment.update({
    where: { id: comment.id },
    data: { body: trimmed },
    select: COMMENT_SELECT,
  });
  return Response.json(updated);
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment) {
    return Response.json({ error: "Comment not found" }, { status: 404 });
  }

  await prisma.comment.delete({ where: { id: comment.id } });
  return Response.json({ ok: true });
}
