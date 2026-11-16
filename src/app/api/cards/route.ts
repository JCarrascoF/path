import { prisma } from "@/lib/prisma";
import { serializeCard } from "./lib";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { columnId, title, sourceDocumentId } = body as {
    columnId?: unknown;
    title?: unknown;
    sourceDocumentId?: unknown;
  };

  if (typeof columnId !== "string") {
    return Response.json({ error: "columnId must be a string" }, { status: 400 });
  }
  // El título puede quedar vacío y editarse después (board.md R9).
  if (title !== undefined && typeof title !== "string") {
    return Response.json({ error: "title must be a string" }, { status: 400 });
  }
  if (sourceDocumentId !== undefined && typeof sourceDocumentId !== "string") {
    return Response.json(
      { error: "sourceDocumentId must be a string" },
      { status: 400 }
    );
  }

  const column = await prisma.column.findUnique({ where: { id: columnId } });
  if (!column) {
    return Response.json({ error: "Column not found" }, { status: 404 });
  }

  if (sourceDocumentId !== undefined) {
    const doc = await prisma.document.findUnique({ where: { id: sourceDocumentId } });
    if (!doc) {
      return Response.json({ error: "Source document not found" }, { status: 404 });
    }
  }

  const last = await prisma.card.findFirst({
    where: { columnId: column.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const card = await prisma.card.create({
    data: {
      columnId: column.id,
      // La card nace al final de la columna (board.md R9).
      sortOrder: (last?.sortOrder ?? -1) + 1,
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(sourceDocumentId !== undefined ? { sourceDocumentId } : {}),
      // Nace dentro de una columna final: queda completada (board.md R12).
      ...(column.isDone ? { completedAt: new Date() } : {}),
    },
    include: { cardTags: { include: { tag: { select: { id: true, name: true, color: true } } } } },
  });

  return Response.json(serializeCard(card), { status: 201 });
}
