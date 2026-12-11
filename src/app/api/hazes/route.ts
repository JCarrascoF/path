import { prisma } from "@/lib/prisma";
import Fuse from "fuse.js";
import type { LinkPreview } from "@/lib/hazeLinkPreview";
import { scheduleHazeLinkPreviewRefresh } from "@/lib/linkPreviewServer";
import { ensureDefaultDesk, pickDeskByTagAffinity } from "@/lib/hazeDesks";
import { ensureAutoTagReviewScheduler, scheduleHazeAutoTag } from "@/lib/hazeAutoTag";

type HazeRow = {
  id: string;
  contentMdx: string;
  linkPreview?: unknown;
  deskId: string;
  posX: number | null;
  posY: number | null;
  posZ: number;
  createdAt: Date;
  updatedAt: Date;
  hazeTags: { source?: "manual" | "auto"; tag: { id: string; name: string; color: string | null } }[];
  _count?: { attachments: number };
  attachments?: { id: string; mimeType: string }[];
};

function parseCsv(param: string | null): string[] {
  if (!param) return [];
  return param.split(",").map((s) => s.trim()).filter(Boolean);
}

function toRow(h: HazeRow) {
  const firstImg = h.attachments?.find((a) => a.mimeType.startsWith("image/") && a.mimeType !== "image/svg+xml");
  return {
    id: h.id,
    contentMdx: h.contentMdx,
    linkPreview: (h.linkPreview as LinkPreview | null) ?? null,
    deskId: h.deskId,
    posX: h.posX ?? null,
    posY: h.posY ?? null,
    posZ: h.posZ ?? 0,
    createdAt: h.createdAt.toISOString(),
    updatedAt: h.updatedAt.toISOString(),
    tags: h.hazeTags.map((ht) => ({
      id: ht.tag.id,
      name: ht.tag.name,
      color: ht.tag.color ?? null,
      source: ht.source ?? "manual",
    })),
    attachmentsCount: h._count?.attachments ?? 0,
    previewImageUrl: firstImg ? `/api/attachments/${firstImg.id}` : null,
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const tagsSelected = parseCsv(url.searchParams.get("tagsSelected"));
  const tagsExcluded = parseCsv(url.searchParams.get("tagsExcluded"));
  const untagged = url.searchParams.get("untagged") === "true";
  const dateFrom = url.searchParams.get("dateFrom");
  const dateTo = url.searchParams.get("dateTo");

  const where: Record<string, unknown> = {};

  if (untagged) {
    where.hazeTags = { none: {} };
  } else {
    if (tagsSelected.length > 0) {
      // AND: el haze debe tener TODAS las tags seleccionadas.
      // Se implementa como una lista de condiciones `some` (una por tag).
      const selectedConditions = tagsSelected.map((tagId) => ({
        hazeTags: { some: { tagId } },
      }));
      where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...selectedConditions];
    }
    if (tagsExcluded.length > 0) {
      // OR de exclusiones: el haze NO debe tener ninguna de las tags excluidas.
      // Se implementa como `none` por cada tag excluida (AND de none).
      const excludedConditions = tagsExcluded.map((tagId) => ({
        hazeTags: { none: { tagId } },
      }));
      const existing = where.AND;
      where.AND = [
        ...(Array.isArray(existing) ? existing : []),
        ...excludedConditions,
      ];
    }
  }

  if (dateFrom || dateTo) {
    const createdAt: Record<string, Date> = {};
    if (dateFrom) createdAt.gte = new Date(dateFrom);
    if (dateTo) createdAt.lte = new Date(dateTo);
    where.createdAt = createdAt;
  }

  let rows = await prisma.haze.findMany({
    where,
    include: {
      hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
      _count: { select: { attachments: true } },
      attachments: {
        where: { mimeType: { startsWith: "image/" } },
        orderBy: { createdAt: "asc" },
        take: 3,
        select: { id: true, mimeType: true },
      },
    },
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
  const requestedDeskId = (body as { deskId?: unknown })?.deskId;

  if (typeof contentMdx !== "string") {
    return Response.json({ error: "contentMdx must be a string" }, { status: 400 });
  }

  const validTagIds = Array.isArray(tagIds) ? (tagIds as string[]).filter((t) => typeof t === "string") : [];

  // G4: filtrar contra tags existentes antes de crear links.
  const existingTags = validTagIds.length > 0
    ? await prisma.tag.findMany({ where: { id: { in: validTagIds } }, select: { id: true } })
    : [];
  const existingTagIds = new Set(existingTags.map((t) => t.id));
  const tagIdsToLink = validTagIds.filter((id) => existingTagIds.has(id));

  let resolvedDeskId: string | null = null;
  if (typeof requestedDeskId === "string" && requestedDeskId.trim()) {
    const desk = await prisma.hazeDesk.findUnique({
      where: { id: requestedDeskId.trim() },
      select: { id: true },
    });
    if (desk) resolvedDeskId = desk.id;
  }
  if (!resolvedDeskId) {
    const targetDesk =
      tagIdsToLink.length > 0
        ? await pickDeskByTagAffinity(tagIdsToLink)
        : await ensureDefaultDesk();
    resolvedDeskId = targetDesk.id;
  }

  const haze = await prisma.haze.create({
    data: {
      contentMdx,
      deskId: resolvedDeskId,
      hazeTags:
        tagIdsToLink.length > 0
          ? { create: tagIdsToLink.map((tagId) => ({ tagId, source: "manual" as const })) }
          : undefined,
    },
    include: { hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } } },
  });

  scheduleHazeLinkPreviewRefresh(haze.id, contentMdx);
  ensureAutoTagReviewScheduler();
  if (haze.hazeTags.length === 0) {
    scheduleHazeAutoTag(haze.id);
  }

  return Response.json(toRow(haze), { status: 201 });
}
