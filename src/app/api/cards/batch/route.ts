import { prisma } from "@/lib/prisma";
import { columnReindexOperations } from "../lib";

const ACTIONS = ["archive", "delete"] as const;

/** Acciones en bloque sobre cards seleccionadas (board.md R15). */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { ids, action } = body as { ids?: unknown; action?: unknown };

  if (!Array.isArray(ids) || ids.length === 0 || ids.some((i) => typeof i !== "string")) {
    return Response.json({ error: "ids must be a non-empty string array" }, { status: 400 });
  }
  if (typeof action !== "string" || !ACTIONS.includes(action as (typeof ACTIONS)[number])) {
    return Response.json({ error: "action must be archive or delete" }, { status: 400 });
  }

  const cardIds = Array.from(new Set(ids as string[]));
  const cards = await prisma.card.findMany({
    where: { id: { in: cardIds } },
    select: { id: true, archivedAt: true, columnId: true },
  });
  if (cards.length !== cardIds.length) {
    return Response.json({ error: "Some cards do not exist" }, { status: 404 });
  }

  if (action === "delete") {
    // El borrado en bloque solo existe en la vista de archivadas (R15).
    if (cards.some((c) => !c.archivedAt)) {
      return Response.json(
        { error: "Only archived cards can be deleted" },
        { status: 409 }
      );
    }
    const result = await prisma.card.deleteMany({ where: { id: { in: cardIds } } });
    return Response.json({ ok: true, count: result.count });
  }

  // Archivar en bloque no toca `completedAt` (R13).
  const result = await prisma.card.updateMany({
    where: { id: { in: cardIds }, archivedAt: null },
    data: { archivedAt: new Date() },
  });

  const columns = Array.from(
    new Set(cards.filter((c) => !c.archivedAt).map((c) => c.columnId))
  );
  for (const columnId of columns) {
    await prisma.$transaction(await columnReindexOperations(columnId));
  }

  return Response.json({ ok: true, count: result.count });
}
