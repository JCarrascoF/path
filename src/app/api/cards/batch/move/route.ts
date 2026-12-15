import { prisma } from "@/lib/prisma";

/**
 * Mueve varias cards activas en bloque a una columna destino (opcionalmente en
 * una posición concreta), conservando su orden relativo, ajustando `completedAt`
 * según `isDone` y reindexando densamente todas las columnas afectadas (board.md R11, R12, R15).
 */
export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { ids, columnId, position } = body as {
    ids?: unknown;
    columnId?: unknown;
    position?: unknown;
  };

  if (!Array.isArray(ids) || ids.length === 0 || ids.some((i) => typeof i !== "string")) {
    return Response.json({ error: "ids must be a non-empty string array" }, { status: 400 });
  }
  if (typeof columnId !== "string") {
    return Response.json({ error: "columnId must be a string" }, { status: 400 });
  }
  if (position !== undefined && (typeof position !== "number" || !Number.isInteger(position))) {
    return Response.json({ error: "position must be an integer" }, { status: 400 });
  }

  const cardIds = Array.from(new Set(ids as string[]));
  const [target, movingCards] = await Promise.all([
    prisma.column.findUnique({ where: { id: columnId } }),
    prisma.card.findMany({
      where: { id: { in: cardIds } },
      select: { id: true, columnId: true, completedAt: true, archivedAt: true },
    }),
  ]);

  if (!target) {
    return Response.json({ error: "Target column not found" }, { status: 404 });
  }
  if (movingCards.length !== cardIds.length) {
    return Response.json({ error: "Some cards do not exist" }, { status: 404 });
  }
  if (movingCards.some((c) => c.archivedAt !== null)) {
    return Response.json({ error: "Cannot batch-move archived cards" }, { status: 409 });
  }

  const movingById = new Map(movingCards.map((c) => [c.id, c]));
  const movingSet = new Set(cardIds);
  const sourceColumnIds = Array.from(
    new Set(movingCards.map((c) => c.columnId).filter((cid) => cid !== target.id))
  );

  const [targetCards, ...sourceCardLists] = await Promise.all([
    prisma.card.findMany({
      where: { columnId: target.id },
      select: { id: true, archivedAt: true },
      orderBy: { sortOrder: "asc" },
    }),
    ...sourceColumnIds.map((cid) =>
      prisma.card.findMany({
        where: { columnId: cid },
        select: { id: true, archivedAt: true },
        orderBy: { sortOrder: "asc" },
      })
    ),
  ]);

  const activeOthers = targetCards
    .filter((c) => !c.archivedAt && !movingSet.has(c.id))
    .map((c) => c.id);
  const archivedOthers = targetCards.filter((c) => c.archivedAt).map((c) => c.id);

  const insertAt = position !== undefined ? position : activeOthers.length;
  if (insertAt < 0 || insertAt > activeOthers.length) {
    return Response.json({ error: "position out of range" }, { status: 400 });
  }

  const activeOrder = [
    ...activeOthers.slice(0, insertAt),
    ...cardIds,
    ...activeOthers.slice(insertAt),
  ];
  const targetOrder = [...activeOrder, ...archivedOthers];
  const now = new Date();

  const operations = targetOrder.map((cardId, index) => {
    const moving = movingById.get(cardId);
    if (!moving) {
      return prisma.card.update({ where: { id: cardId }, data: { sortOrder: index } });
    }
    const completedAt = target.isDone ? moving.completedAt ?? now : null;
    return prisma.card.update({
      where: { id: cardId },
      data: { columnId: target.id, sortOrder: index, completedAt },
    });
  });

  // Reindexa densamente las columnas de origen afectadas.
  sourceCardLists.forEach((cards) => {
    const remaining = cards.filter((c) => !movingSet.has(c.id));
    const ordered = [
      ...remaining.filter((c) => !c.archivedAt).map((c) => c.id),
      ...remaining.filter((c) => c.archivedAt).map((c) => c.id),
    ];
    ordered.forEach((cardId, index) => {
      operations.push(prisma.card.update({ where: { id: cardId }, data: { sortOrder: index } }));
    });
  });

  await prisma.$transaction(operations);

  return Response.json({ ok: true, count: cardIds.length });
}
