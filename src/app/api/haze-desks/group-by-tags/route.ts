import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks, ensureDefaultDesk } from "@/lib/hazeDesks";

/**
 * Redistributes all hazes into desks by their primary tag (first tag alphabetically),
 * placing untagged hazes in the first desk (`order: 0`).
 */
export async function POST() {
  await prisma.$transaction(async (tx) => {
    const firstDesk = await ensureDefaultDesk(tx);
    const hazes = await tx.haze.findMany({
      include: {
        hazeTags: {
          include: { tag: { select: { id: true, name: true } } },
        },
      },
    });

    // Group hazes by primary tag name (null = untagged -> firstDesk)
    const groups = new Map<string | null, string[]>();
    for (const h of hazes) {
      const sortedTags = [...h.hazeTags].sort((a, b) =>
        a.tag.name.localeCompare(b.tag.name)
      );
      const primaryTagName = sortedTags[0]?.tag.name ?? null;
      const list = groups.get(primaryTagName) ?? [];
      list.push(h.id);
      groups.set(primaryTagName, list);
    }

    const existingDesks = await tx.hazeDesk.findMany({ orderBy: { order: "asc" } });
    let nextOrder = (existingDesks[existingDesks.length - 1]?.order ?? 0) + 1;

    // Untagged hazes go to firstDesk
    const untaggedIds = groups.get(null) ?? [];
    if (untaggedIds.length > 0) {
      await tx.haze.updateMany({
        where: { id: { in: untaggedIds } },
        data: { deskId: firstDesk.id, posX: null, posY: null, posZ: 0 },
      });
    }

    const tagNames = [...groups.keys()]
      .filter((k): k is string => k !== null)
      .sort((a, b) => a.localeCompare(b));

    // Reuse existing non-first desks when available, or create new ones
    const reusableDesks = existingDesks.filter((d) => d.id !== firstDesk.id);
    let reuseIdx = 0;

    for (const tagName of tagNames) {
      const ids = groups.get(tagName) ?? [];
      if (ids.length === 0) continue;

      let deskId: string;
      if (reuseIdx < reusableDesks.length) {
        const reused = reusableDesks[reuseIdx++];
        await tx.hazeDesk.update({
          where: { id: reused.id },
          data: { name: tagName },
        });
        deskId = reused.id;
      } else {
        const created = await tx.hazeDesk.create({
          data: { name: tagName, order: nextOrder++ },
        });
        deskId = created.id;
      }

      await tx.haze.updateMany({
        where: { id: { in: ids } },
        data: { deskId, posX: null, posY: null, posZ: 0 },
      });
    }

    await cleanupEmptyDesks(tx);
  });

  return Response.json({ ok: true });
}
