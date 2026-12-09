import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { hazeIds?: unknown; targetDeskId?: unknown };
  const hazeIds = Array.isArray(b.hazeIds)
    ? b.hazeIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  const targetDeskId = typeof b.targetDeskId === "string" ? b.targetDeskId.trim() : "";

  if (hazeIds.length === 0 || !targetDeskId) {
    return Response.json({ error: "hazeIds and targetDeskId are required" }, { status: 400 });
  }

  const targetDesk = await prisma.hazeDesk.findUnique({
    where: { id: targetDeskId },
    select: { id: true },
  });
  if (!targetDesk) {
    return Response.json({ error: "Target desk not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.haze.updateMany({
      where: { id: { in: hazeIds } },
      data: { deskId: targetDeskId, posX: null, posY: null, posZ: 0 },
    });
    await cleanupEmptyDesks(tx, [targetDeskId]);
  });

  return Response.json({ ok: true });
}
