import { prisma } from "@/lib/prisma";
import { ensureDefaultDesk, normalizeDeskName } from "@/lib/hazeDesks";

type HazePreviewRow = {
  hazeId: string;
  deskId: string;
  posX: number | null;
  posY: number | null;
  posZ: number;
  contentWeight: number;
  tagId: string | null;
  tagColor: string | null;
};

export async function GET() {
  await ensureDefaultDesk();
  const desks = await prisma.hazeDesk.findMany({
    orderBy: { order: "asc" },
    include: { _count: { select: { hazes: true } } },
  });
  const hazeRows = await prisma.$queryRaw<HazePreviewRow[]>`
    SELECT h."id" AS "hazeId", h."deskId", h."posX", h."posY", h."posZ",
           least(400, length(trim(h."contentMdx")))::float AS "contentWeight",
           t."id" AS "tagId", t."color" AS "tagColor"
    FROM "hazes" h
    LEFT JOIN "haze_tags" ht ON ht."hazeId" = h."id"
    LEFT JOIN "tags" t ON t."id" = ht."tagId"
    ORDER BY h."createdAt" DESC
  `;

  const byDesk = new Map<string, HazePreviewRow[]>();
  for (const row of hazeRows) {
    const list = byDesk.get(row.deskId);
    if (list) list.push(row);
    else byDesk.set(row.deskId, [row]);
  }

  return Response.json(
    desks.map((d) => ({
      id: d.id,
      name: d.name ?? null,
      order: d.order,
      hazeCount: d._count.hazes,
      hazes: (byDesk.get(d.id) ?? [])
        .reduce<{ id: string; color: string | null; contentWeight: number; tagIds: string[]; posX: number | null; posY: number | null; posZ: number }[]>((acc, row) => {
          const existing = acc.find((h) => h.id === row.hazeId);
          if (existing) {
            if (row.tagId && !existing.tagIds.includes(row.tagId)) existing.tagIds.push(row.tagId);
            if (row.tagColor && !existing.color) existing.color = row.tagColor;
            return acc;
          }
          acc.push({
            id: row.hazeId,
            color: row.tagColor ?? null,
            contentWeight: row.contentWeight,
            tagIds: row.tagId ? [row.tagId] : [],
            posX: row.posX ?? null,
            posY: row.posY ?? null,
            posZ: row.posZ ?? 0,
          });
          return acc;
        }, []),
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
