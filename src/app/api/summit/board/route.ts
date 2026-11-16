import { prisma } from "@/lib/prisma";

const DEFAULT_COLUMNS = [
  { name: "Backlog", isDone: false },
  { name: "En curso", isDone: false },
  { name: "Hecho", isDone: true },
];

/** Crea las columnas iniciales del tablero (board.md R1). */
async function seedBoard() {
  const existing = await prisma.column.count();
  if (existing > 0) return;

  await prisma.column.createMany({
    data: DEFAULT_COLUMNS.map((column, index) => ({ ...column, sortOrder: index })),
  });
}

/**
 * Tablero: columnas con sus cards activas, ordenadas por `sortOrder`.
 * Con `?includeArchived=1` añade la lista de archivadas para la vista de
 * archivadas (board.md X7).
 */
export async function GET(req: Request) {
  await seedBoard();

  const includeArchived = new URL(req.url).searchParams.get("includeArchived") === "1";

  const columns = await prisma.column.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      name: true,
      sortOrder: true,
      isDone: true,
      cards: {
        where: { archivedAt: null },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          title: true,
          priority: true,
          dueDate: true,
          completedAt: true,
          sortOrder: true,
          columnId: true,
          sourceDocumentId: true,
          cardTags: { select: { tag: { select: { id: true, name: true, color: true } } } },
        },
      },
    },
  });

  return Response.json({
    columns: columns.map((column) => ({
      ...column,
      cards: column.cards.map((card) => ({
        ...card,
        tags: card.cardTags.map((cardTag) => cardTag.tag),
        cardTags: undefined,
      })),
    })),
    ...(includeArchived
      ? {
          archived: (
            await prisma.card.findMany({
              where: { archivedAt: { not: null } },
              orderBy: { archivedAt: "desc" },
              select: {
                id: true,
                title: true,
                priority: true,
                dueDate: true,
                completedAt: true,
                sortOrder: true,
                columnId: true,
                sourceDocumentId: true,
                cardTags: {
                  select: { tag: { select: { id: true, name: true, color: true } } },
                },
              },
            })
          ).map((card) => ({
            ...card,
            tags: card.cardTags.map((cardTag) => cardTag.tag),
            cardTags: undefined,
          })),
        }
      : {}),
  });
}
