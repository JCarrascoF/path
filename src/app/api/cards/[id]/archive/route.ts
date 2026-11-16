import { prisma } from "@/lib/prisma";
import { columnReindexOperations } from "../../lib";

type Params = { params: Promise<{ id: string }> };

/**
 * Archiva una card: la retira del tablero sin tocar `completedAt` (board.md R13).
 */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }

  const updated = await prisma.card.update({
    where: { id: card.id },
    data: { archivedAt: card.archivedAt ?? new Date() },
  });
  if (!card.archivedAt) {
    await prisma.$transaction(await columnReindexOperations(card.columnId));
  }
  return Response.json(updated);
}
