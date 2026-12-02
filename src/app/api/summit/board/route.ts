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
 * Orden de las cards dentro de la columna (filtering.md R12, R15). `manual` usa
 * el `sortOrder` denso; los demás órdenes desempatan por él para que el orden
 * manual guardado siga siendo determinista al volver a `Manual` (R14).
 */
const CARD_ORDERS = {
  manual: [{ sortOrder: "asc" }],
  dueDate: [{ dueDate: { sort: "asc", nulls: "last" } }, { sortOrder: "asc" }],
  priority: [{ priority: { sort: "desc", nulls: "last" } }, { sortOrder: "asc" }],
} as const;

type CardOrder = keyof typeof CARD_ORDERS;

/**
 * Tablero: columnas con sus cards activas. Con `?includeArchived=1` añade la
 * lista de archivadas para la vista de archivadas (board.md X7). Con
 * `?order=dueDate|priority` ordena las cards de cada columna (filtering.md §3).
 */
export async function GET(req: Request) {
  await seedBoard();

  const query = new URL(req.url).searchParams;
  const includeArchived = query.get("includeArchived") === "1";
  const requestedOrder = query.get("order");
  const order: CardOrder =
    requestedOrder !== null && requestedOrder in CARD_ORDERS
      ? (requestedOrder as CardOrder)
      : "manual";

  const columns = await prisma.column.findMany({
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      name: true,
      sortOrder: true,
      isDone: true,
      cards: {
        where: { archivedAt: null },
        orderBy: [...CARD_ORDERS[order]],
        select: {
          id: true,
          title: true,
          descriptionMdx: true,
          priority: true,
          dueDate: true,
          completedAt: true,
          sortOrder: true,
          columnId: true,
          sourceDocumentId: true,
          cardTags: { select: { tag: { select: { id: true, name: true, color: true } } } },
          _count: { select: { comments: true, attachments: true } },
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
        commentsCount: card._count.comments,
        attachmentsCount: card._count.attachments,
        cardTags: undefined,
        _count: undefined,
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
