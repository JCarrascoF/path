import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { sourceDeskIds?: unknown; targetDeskId?: unknown };
  const targetDeskId = typeof b.targetDeskId === "string" ? b.targetDeskId.trim() : "";
  const sourceDeskIds = Array.isArray(b.sourceDeskIds)
    ? b.sourceDeskIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0 && id !== targetDeskId
      )
    : [];

  if (!targetDeskId || sourceDeskIds.length === 0) {
    return Response.json(
      { error: "targetDeskId and at least one distinct sourceDeskId are required" },
      { status: 400 }
    );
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
      where: { deskId: { in: sourceDeskIds } },
      data: { deskId: targetDeskId, posX: null, posY: null, posZ: 0 },
    });
    await tx.hazeDesk.deleteMany({
      where: { id: { in: sourceDeskIds } },
    });
    await cleanupEmptyDesks(tx, [targetDeskId]);
  });

  return Response.json({ ok: true, targetDeskId });
}
