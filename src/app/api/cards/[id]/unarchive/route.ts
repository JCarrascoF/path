import { prisma } from "@/lib/prisma";
import { columnReindexOperations } from "../../lib";

type Params = { params: Promise<{ id: string }> };

/** Desarchiva una card: vuelve al tablero en la posición que tenía (board.md R13). */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }

  const updated = await prisma.card.update({
    where: { id: card.id },
    data: { archivedAt: null },
  });
  if (card.archivedAt) {
    // Vuelve al final de las activas, en orden denso (board.md R13).
    await prisma.$transaction(await columnReindexOperations(card.columnId));
  }
  return Response.json(updated);
}
