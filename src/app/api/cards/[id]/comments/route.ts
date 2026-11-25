import { prisma } from "@/lib/prisma";
import { appendCardComment } from "@/lib/mcp/domain";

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

  try {
    const comment = await appendCardComment(card.id, text);
    return Response.json(comment, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "body must not be empty") {
      return Response.json({ error: "body must not be empty" }, { status: 400 });
    }
    return Response.json({ error: message || "Failed to create comment" }, { status: 500 });
  }
}
