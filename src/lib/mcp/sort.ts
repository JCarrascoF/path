import { prisma } from "@/lib/prisma";

/**
 * Densely-ordered append key for a document sibling group (technical.md §4).
 * Mirrors the `(last?.sortOrder ?? -1) + 1` pattern used by the REST routes
 * (`/api/projects/[id]/docs`, `/api/docs/[id]/children`) so MCP-created docs
 * never collide with existing order keys after deletions.
 */
export async function nextDocumentSortOrder(projectId: string, parentId: string | null) {
  const last = await prisma.document.findFirst({
    where: { projectId, parentId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return (last?.sortOrder ?? -1) + 1;
}

/**
 * Densely-ordered append key for a card column (technical.md §4), matching
 * `POST /api/cards`. Active cards only — archived rows stay at the tail and
 * are re-densified by `columnReindexOperations`.
 */
export async function nextCardSortOrder(columnId: string) {
  const last = await prisma.card.findFirst({
    where: { columnId, archivedAt: null },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return (last?.sortOrder ?? -1) + 1;
}
