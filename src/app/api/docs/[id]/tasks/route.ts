import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/**
 * Tareas de un documento: cards cuyo origen es ese documento
 * (docs/ground/spec/doc-tasks.md R1, R2). Activas primero por su orden de
 * tablero y archivadas al final; la lista se deriva en el render y es de solo
 * lectura (X2), así que Ground no guarda ningún estado de tareas.
 */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id }, select: { id: true } });
  if (!doc) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const cards = await prisma.card.findMany({
    where: { sourceDocumentId: doc.id },
    select: {
      id: true,
      title: true,
      priority: true,
      dueDate: true,
      archivedAt: true,
      column: { select: { id: true, name: true, sortOrder: true, isDone: true } },
      sortOrder: true,
    },
  });

  const tasks = cards
    .sort((a, b) => {
      // R2: las archivadas van al final, sin mezclarse con las activas.
      const archived = Number(a.archivedAt !== null) - Number(b.archivedAt !== null);
      if (archived !== 0) return archived;
      const byColumn = a.column.sortOrder - b.column.sortOrder;
      return byColumn !== 0 ? byColumn : a.sortOrder - b.sortOrder;
    })
    .map((card) => ({
      id: card.id,
      title: card.title,
      priority: card.priority,
      dueDate: card.dueDate,
      archived: card.archivedAt !== null,
      column: {
        id: card.column.id,
        name: card.column.name,
        isDone: card.column.isDone,
      },
    }));

  return Response.json(tasks);
}
