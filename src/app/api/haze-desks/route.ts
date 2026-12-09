import { prisma } from "@/lib/prisma";
import { ensureDefaultDesk, normalizeDeskName } from "@/lib/hazeDesks";

export async function GET() {
  await ensureDefaultDesk();
  const desks = await prisma.hazeDesk.findMany({
    orderBy: { order: "asc" },
    include: {
      _count: { select: { hazes: true } },
      hazes: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          contentMdx: true,
          posX: true,
          posY: true,
          posZ: true,
          hazeTags: {
            select: {
              tag: { select: { id: true, color: true } },
            },
          },
        },
      },
    },
  });
  return Response.json(
    desks.map((d) => ({
      id: d.id,
      name: d.name ?? null,
      order: d.order,
      hazeCount: d._count.hazes,
      hazes: d.hazes.map((h) => {
        const colors = h.hazeTags.map((ht) => ht.tag.color).filter((c): c is string => Boolean(c));
        return {
          id: h.id,
          color: colors[0] ?? null,
          contentWeight: Math.min(400, h.contentMdx.trim().length),
          tagIds: h.hazeTags.map((ht) => ht.tag.id),
          posX: h.posX ?? null,
          posY: h.posY ?? null,
          posZ: h.posZ ?? 0,
        };
      }),
    }))
  );
}

export async function POST(req: Request) {
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // Allow empty body
  }

  const name = normalizeDeskName((body as { name?: unknown })?.name);
  const last = await prisma.hazeDesk.findFirst({
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const nextOrder = (last?.order ?? -1) + 1;

  const desk = await prisma.hazeDesk.create({
    data: { name, order: nextOrder },
  });

  return Response.json(
    { id: desk.id, name: desk.name ?? null, order: desk.order, hazeCount: 0, hazes: [] },
    { status: 201 }
  );
}
