import { prisma } from "@/lib/prisma";

interface SplitChunk {
  name: string | null;
  hazeIds: string[];
}

/**
 * Splits overflowing unpositioned hazes from `sourceDeskId` into consecutive
 * newly created desks immediately following `sourceDeskId` in `order`.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { sourceDeskId?: unknown; chunks?: unknown };
  const sourceDeskId = typeof b.sourceDeskId === "string" ? b.sourceDeskId.trim() : "";
  if (!sourceDeskId || !Array.isArray(b.chunks) || b.chunks.length === 0) {
    return Response.json(
      { error: "sourceDeskId and non-empty chunks array are required" },
      { status: 400 }
    );
  }

  const chunks: SplitChunk[] = [];
  for (const raw of b.chunks) {
    if (!raw || typeof raw !== "object") {
      return Response.json({ error: "Invalid chunk entry" }, { status: 400 });
    }
    const c = raw as { name?: unknown; hazeIds?: unknown };
    const name = typeof c.name === "string" && c.name.trim().length > 0 ? c.name.trim() : null;
    const hazeIds = Array.isArray(c.hazeIds)
      ? c.hazeIds.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [];
    if (hazeIds.length === 0) {
      return Response.json({ error: "Each chunk must include hazeIds" }, { status: 400 });
    }
    chunks.push({ name, hazeIds });
  }

  const sourceDesk = await prisma.hazeDesk.findUnique({
    where: { id: sourceDeskId },
    select: { id: true, order: true },
  });
  if (!sourceDesk) {
    return Response.json({ error: "Source desk not found" }, { status: 404 });
  }

  const createdDeskIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    await tx.hazeDesk.updateMany({
      where: { order: { gt: sourceDesk.order } },
      data: { order: { increment: chunks.length } },
    });

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const created = await tx.hazeDesk.create({
        data: {
          name: chunk.name,
          order: sourceDesk.order + 1 + i,
        },
      });
      createdDeskIds.push(created.id);

      await tx.haze.updateMany({
        where: {
          id: { in: chunk.hazeIds },
          deskId: sourceDeskId,
        },
        data: {
          deskId: created.id,
          posX: null,
          posY: null,
          posZ: 0,
        },
      });
    }
  });

  return Response.json({ ok: true, createdDeskIds });
}
