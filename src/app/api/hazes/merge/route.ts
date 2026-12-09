import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { hazeIds?: unknown };
  if (!Array.isArray(b.hazeIds) || (b.hazeIds as unknown[]).length < 2) {
    return Response.json({ error: "hazeIds must contain at least 2 ids" }, { status: 400 });
  }
  const hazeIds = (b.hazeIds as unknown[]).filter((x) => typeof x === "string") as string[];

  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.haze.findMany({
      where: { id: { in: hazeIds } },
      include: { hazeTags: true },
    });

    if (rows.length !== hazeIds.length) {
      throw Object.assign(new Error("One or more hazes not found"), { status: 404 });
    }

    // Preserve order of hazeIds (selection order)
    const ordered = hazeIds.map((id) => rows.find((r) => r.id === id)!);

    const mergedContent = ordered.map((h) => h.contentMdx).join("\n---\n");
    const oldest = ordered.reduce((min, h) => (h.createdAt < min ? h.createdAt : min), ordered[0].createdAt);
    const allTagIds = [...new Set(ordered.flatMap((h) => h.hazeTags.map((ht) => ht.tagId)))];

    const merged = await tx.haze.create({
      data: {
        contentMdx: mergedContent,
        deskId: ordered[0].deskId,
        createdAt: oldest,
        hazeTags: allTagIds.length > 0 ? { create: allTagIds.map((tagId) => ({ tagId })) } : undefined,
      },
      include: { hazeTags: { include: { tag: { select: { id: true, name: true } } } } },
    });

    await tx.attachment.updateMany({
      where: { hazeId: { in: hazeIds } },
      data: { hazeId: merged.id },
    });

    await tx.haze.deleteMany({ where: { id: { in: hazeIds } } });
    await cleanupEmptyDesks(tx);

    return merged;
  });

  return Response.json(
    {
      id: result.id,
      contentMdx: result.contentMdx,
      deskId: result.deskId,
      createdAt: result.createdAt.toISOString(),
      updatedAt: result.updatedAt.toISOString(),
      tags: result.hazeTags.map((ht) => ({ id: ht.tag.id, name: ht.tag.name })),
    },
    { status: 201 }
  );
}
