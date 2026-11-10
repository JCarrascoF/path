import { prisma } from "@/lib/prisma";
import Fuse from "fuse.js";

type HazeRow = {
  id: string;
  contentMdx: string;
  createdAt: Date;
  updatedAt: Date;
  hazeTags: { tag: { id: string; name: string } }[];
};

function parseCsv(param: string | null): string[] {
  if (!param) return [];
  return param.split(",").map((s) => s.trim()).filter(Boolean);
}

function toRow(h: HazeRow) {
  return {
    id: h.id,
    contentMdx: h.contentMdx,
    createdAt: h.createdAt.toISOString(),
    updatedAt: h.updatedAt.toISOString(),
    tags: h.hazeTags.map((ht) => ({ id: ht.tag.id, name: ht.tag.name })),
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const tagsSelected = parseCsv(url.searchParams.get("tagsSelected"));
  const tagsExcluded = parseCsv(url.searchParams.get("tagsExcluded"));
  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");

  let where: Record<string, unknown> = {};

  if (tagsSelected.length > 0) {
    where.hazeTags = { every: { tagId: { in: tagsSelected } } };
  }
  if (tagsExcluded.length > 0) {
    const existing = where.AND;
    where.AND = [
      ...(Array.isArray(existing) ? existing : []),
      { OR: tagsExcluded.map((tagId) => ({ hazeTags: { some: { tagId } } })) },
    ];
  }

  if (dateFrom || dateTo) {
    const createdAt: Record<string, Date> = {};
    if (dateFrom) createdAt.gte = new Date(dateFrom);
    if (dateTo) createdAt.lte = new Date(dateTo);
    where.createdAt = createdAt;
  }

  let rows = await prisma.haze.findMany({
    where,
    include: { hazeTags: { include: { tag: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: "desc" },
  });

  if (q.trim()) {
    const fuse = new Fuse(rows, { keys: ["contentMdx"], threshold: 0.6, ignoreLocation: true });
    const results = fuse.search(q.trim());
    rows = results.map((r) => r.item);
  }

  return Response.json(rows.map(toRow));
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const contentMdx = (body as { contentMdx?: unknown })?.contentMdx;
  const tagIds = (body as { tagIds?: unknown })?.tagIds;

  if (typeof contentMdx !== "string") {
    return Response.json({ error: "contentMdx must be a string" }, { status: 400 });
  }

  const validTagIds = Array.isArray(tagIds) ? (tagIds as string[]).filter((t) => typeof t === "string") : [];

  const haze = await prisma.haze.create({
    data: {
      contentMdx,
      hazeTags: validTagIds.length > 0 ? { create: validTagIds.map((tagId) => ({ tagId })) } : undefined,
    },
    include: { hazeTags: { include: { tag: { select: { id: true, name: true } } } } },
  });

  return Response.json(toRow(haze), { status: 201 });
}
