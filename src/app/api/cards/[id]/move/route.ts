import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/**
 * Mueve una card a otra columna y/o posición (board.md R10).
 * Reindexa la columna con el array resultante y ajusta `completedAt` según
 * `isDone` de la columna destino (R12). El orden denso cubre también las cards
 * archivadas, que quedan después de las activas (technical.md §4).
 */
export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { columnId, position } = body as { columnId?: unknown; position?: unknown };

  if (typeof columnId !== "string") {
    return Response.json({ error: "columnId must be a string" }, { status: 400 });
  }
  if (typeof position !== "number" || !Number.isInteger(position)) {
    return Response.json({ error: "position must be an integer" }, { status: 400 });
  }

  const target = await prisma.column.findUnique({ where: { id: columnId } });
  if (!target) {
    return Response.json({ error: "Target column not found" }, { status: 404 });
  }

  const [targetCards, sourceCards] = await Promise.all([
    prisma.card.findMany({
      where: { columnId: target.id },
      select: { id: true, archivedAt: true },
      orderBy: { sortOrder: "asc" },
    }),
    card.columnId === target.id
      ? Promise.resolve([])
      : prisma.card.findMany({
          where: { columnId: card.columnId },
          select: { id: true },
          orderBy: { sortOrder: "asc" },
        }),
  ]);

  const others = targetCards.filter((c) => c.id !== card.id);
  const activeOthers = others.filter((c) => !c.archivedAt);
  const archivedOthers = others.filter((c) => c.archivedAt);

  const activeOrder = activeOthers.map((c) => c.id);
  const archivedOrder = archivedOthers.map((c) => c.id);

  if (card.archivedAt) {
    archivedOrder.push(card.id);
  } else {
    if (position < 0 || position > activeOrder.length) {
      return Response.json({ error: "position out of range" }, { status: 400 });
    }
    activeOrder.splice(position, 0, card.id);
  }

  const order = [...activeOrder, ...archivedOrder];

  const completedAt = target.isDone ? card.completedAt ?? new Date() : null;

  const operations = order.map((cardId, index) =>
    prisma.card.update({
      where: { id: cardId },
      data:
        cardId === card.id
          ? { columnId: target.id, sortOrder: index, completedAt }
          : { sortOrder: index },
    })
  );

  // Reindexa la columna de origen para que quede densa tras la salida.
  if (card.columnId !== target.id) {
    sourceCards
      .filter((c) => c.id !== card.id)
      .forEach((c, index) => {
        operations.push(
          prisma.card.update({ where: { id: c.id }, data: { sortOrder: index } })
        );
      });
  }

  await prisma.$transaction(operations);

  const updated = await prisma.card.findUnique({ where: { id: card.id } });
  return Response.json(updated);
}
