import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; tagId: string }> }
) {
  const { id, tagId } = await params;

  const existing = await prisma.hazeTag.findUnique({
    where: { hazeId_tagId: { hazeId: id, tagId } },
    select: { source: true },
  });
  if (!existing) {
    return Response.json({ error: "Haze tag not found" }, { status: 404 });
  }

  const remaining = await prisma.$transaction(async (tx) => {
    await tx.hazeTag.delete({ where: { hazeId_tagId: { hazeId: id, tagId } } });
    if (existing.source === "auto") {
      await tx.hazeTagDismissal.createMany({
        data: [{ hazeId: id, tagId }],
        skipDuplicates: true,
      });
    }
    return tx.hazeTag.findMany({
      where: { hazeId: id },
      include: { tag: { select: { id: true, name: true, color: true } } },
    });
  });

  return Response.json({
    ok: true,
    tags: remaining.map((ht) => ({
      id: ht.tag.id,
      name: ht.tag.name,
      color: ht.tag.color ?? null,
      source: ht.source,
    })),
  });
}
