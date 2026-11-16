import { prisma } from "@/lib/prisma";

type TagRow = { cardTags: { tag: { id: string; name: string; color: string | null } }[] };

/**
 * Forma pública de una card: los tags salen como `tags` y no como la tabla
 * intermedia `cardTags`, igual que en `GET /api/summit/board`. Sin esto el
 * cliente recibía `tags: undefined` y descartaba los tags al guardar.
 */
export function serializeCard<T extends TagRow>(card: T) {
  const { cardTags, ...rest } = card;
  return { ...rest, tags: cardTags.map((cardTag) => cardTag.tag) };
}

/**
 * Operaciones de reindexado denso de una columna: activas primero en su orden
 * relativo y archivadas después, sin huecos (technical.md §4).
 */
export async function columnReindexOperations(columnId: string) {
  const cards = await prisma.card.findMany({
    where: { columnId },
    select: { id: true, archivedAt: true },
    orderBy: { sortOrder: "asc" },
  });

  const order = [
    ...cards.filter((c) => !c.archivedAt).map((c) => c.id),
    ...cards.filter((c) => c.archivedAt).map((c) => c.id),
  ];

  return order.map((id, index) =>
    prisma.card.update({ where: { id }, data: { sortOrder: index } })
  );
}
