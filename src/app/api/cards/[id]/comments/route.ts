import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const COMMENT_SELECT = { id: true, body: true, createdAt: true } as const;

/** Lista de comentarios en orden cronológico ascendente (card-detail.md R13). */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id }, select: { id: true } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }

  const comments = await prisma.comment.findMany({
    where: { cardId: card.id },
    orderBy: { createdAt: "asc" },
    select: COMMENT_SELECT,
  });
  return Response.json(comments);
}

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id }, select: { id: true } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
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
  // Un comentario vacío no se crea (R16).
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return Response.json({ error: "body must not be empty" }, { status: 400 });
  }

  const comment = await prisma.comment.create({
    data: { cardId: card.id, body: trimmed },
    select: COMMENT_SELECT,
  });
  return Response.json(comment, { status: 201 });
}
