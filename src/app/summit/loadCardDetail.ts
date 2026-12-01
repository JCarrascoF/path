import { prisma } from "@/lib/prisma";
import type { CardDetail } from "./CardPanel";

/**
 * Documentos de Ground candidatos a origen de una card (card-detail.md R10).
 * Se cargan en servidor junto con el panel: no hace falta endpoint propio.
 */
export async function loadSourceDocuments(): Promise<
  { id: string; title: string; projectName: string }[]
> {
  const docs = await prisma.document.findMany({
    select: { id: true, title: true, project: { select: { name: true } } },
    orderBy: [{ project: { name: "asc" } }, { title: "asc" }],
  });
  return docs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    projectName: doc.project.name,
  }));
}

export async function loadBoardColumns(): Promise<
  { id: string; name: string }[]
> {
  return prisma.column.findMany({
    select: { id: true, name: true },
    orderBy: { sortOrder: "asc" },
  });
}

/**
 * Carga la card del panel en servidor (technical.md §5). Devuelve `null` si no
 * existe: el panel muestra el estado "no encontrada" (card-detail.md R3).
 */
export async function loadCardDetail(id: string): Promise<CardDetail | null> {
  const card = await prisma.card.findUnique({
    where: { id },
    select: {
      id: true,
      columnId: true,
      title: true,
      descriptionMdx: true,
      priority: true,
      dueDate: true,
      completedAt: true,
      archivedAt: true,
      sourceDocument: { select: { id: true, title: true } },
      cardTags: { select: { tag: { select: { id: true, name: true, color: true } } } },
      comments: {
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, createdAt: true },
      },
    },
  });
  if (!card) return null;

  return {
    id: card.id,
    columnId: card.columnId,
    title: card.title,
    descriptionMdx: card.descriptionMdx,
    priority: card.priority,
    dueDate: card.dueDate ? card.dueDate.toISOString() : null,
    completedAt: card.completedAt ? card.completedAt.toISOString() : null,
    archived: card.archivedAt !== null,
    sourceDocument: card.sourceDocument,
    tags: card.cardTags.map((cardTag) => cardTag.tag),
    comments: card.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
    })),
  };
}
