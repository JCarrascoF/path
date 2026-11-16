import { prisma } from "@/lib/prisma";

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
