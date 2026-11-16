import { prisma } from "@/lib/prisma";
import { validateColumnName } from "../lib";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const column = await prisma.column.findUnique({ where: { id } });
  if (!column) {
    return Response.json({ error: "Column not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { name, isDone } = body as { name?: unknown; isDone?: unknown };

  const data: { name?: string; isDone?: boolean } = {};

  if (name !== undefined) {
    const validation = validateColumnName(name);
    if (!validation.ok) {
      return Response.json({ error: validation.error }, { status: 400 });
    }
    data.name = validation.name;
  }

  if (isDone !== undefined) {
    if (typeof isDone !== "boolean") {
      return Response.json({ error: "isDone must be a boolean" }, { status: 400 });
    }
    data.isDone = isDone;
  }

  if (Object.keys(data).length === 0) {
    return Response.json({ error: "No updatable field provided" }, { status: 400 });
  }

  // Marcar/desmarcar `isDone` no reescribe `completedAt` de las cards actuales
  // (board.md R7): solo afecta a las que entren o salgan después.
  const updated = await prisma.column.update({ where: { id: column.id }, data });
  return Response.json(updated);
}

export async function DELETE(req: Request, { params }: Params) {
  const { id } = await params;
  const column = await prisma.column.findUnique({ where: { id } });
  if (!column) {
    return Response.json({ error: "Column not found" }, { status: 404 });
  }

  const total = await prisma.column.count();
  if (total <= 1) {
    return Response.json({ error: "Cannot delete the last column" }, { status: 409 });
  }

  let body: unknown = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const moveToColumnId = (body as { moveToColumnId?: unknown })?.moveToColumnId;

  // Todas las cards de la columna (activas y archivadas) se mueven al destino:
  // nunca hay borrado en cascada (board.md R5).
  const cards = await prisma.card.findMany({
    where: { columnId: column.id },
    select: { id: true, archivedAt: true },
    orderBy: { sortOrder: "asc" },
  });

  if (cards.length > 0 && moveToColumnId === undefined) {
    return Response.json(
      { error: "moveToColumnId is required when the column has cards" },
      { status: 400 }
    );
  }

  let targetId: string | null = null;
  if (moveToColumnId !== undefined) {
    if (typeof moveToColumnId !== "string") {
      return Response.json({ error: "moveToColumnId must be a string" }, { status: 400 });
    }
    if (moveToColumnId === column.id) {
      return Response.json(
        { error: "Cannot move cards to the column being deleted" },
        { status: 400 }
      );
    }
    const target = await prisma.column.findUnique({ where: { id: moveToColumnId } });
    if (!target) {
      return Response.json({ error: "Target column not found" }, { status: 404 });
    }
    targetId = target.id;
  }

  const operations = [];

  if (targetId) {
    // Orden denso: primero las cards activas del destino, luego las activas
    // movidas y al final las archivadas, para no dejar huecos (R5).
    const targetCards = await prisma.card.findMany({
      where: { columnId: targetId },
      select: { id: true, archivedAt: true },
      orderBy: { sortOrder: "asc" },
    });
    const order = [
      ...targetCards.filter((c) => !c.archivedAt).map((c) => c.id),
      ...cards.filter((c) => !c.archivedAt).map((c) => c.id),
      ...targetCards.filter((c) => c.archivedAt).map((c) => c.id),
      ...cards.filter((c) => c.archivedAt).map((c) => c.id),
    ];
    order.forEach((cardId, index) => {
      operations.push(
        prisma.card.update({
          where: { id: cardId },
          data: { columnId: targetId, sortOrder: index },
        })
      );
    });
  }

  const remaining = await prisma.column.findMany({
    where: { id: { not: column.id } },
    select: { id: true },
    orderBy: { sortOrder: "asc" },
  });

  operations.push(prisma.column.delete({ where: { id: column.id } }));
  remaining.forEach((c, index) => {
    operations.push(
      prisma.column.update({ where: { id: c.id }, data: { sortOrder: index } })
    );
  });

  await prisma.$transaction(operations);

  return Response.json({ ok: true });
}
