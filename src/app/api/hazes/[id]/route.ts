import { prisma } from "@/lib/prisma";
import { cleanupStorageKeysBestEffort } from "@/lib/attachments-db";
import type { LinkPreview } from "@/lib/hazeLinkPreview";
import { scheduleHazeLinkPreviewRefresh } from "@/lib/linkPreviewServer";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";
import { scheduleHazeAutoTag } from "@/lib/hazeAutoTag";

function toRow(h: {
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
}) {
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
  };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as {
    contentMdx?: unknown;
    tagIds?: unknown;
    deskId?: unknown;
    posX?: unknown;
    posY?: unknown;
    posZ?: unknown;
  };
  const contentMdx = typeof b.contentMdx === "string" ? b.contentMdx : undefined;
  const tagIds = Array.isArray(b.tagIds) ? (b.tagIds as string[]).filter((t) => typeof t === "string") : undefined;
  const deskId = typeof b.deskId === "string" && b.deskId.trim() ? b.deskId.trim() : undefined;
  const posX =
    b.posX === null
      ? null
      : typeof b.posX === "number" && Number.isFinite(b.posX)
        ? Math.max(0, Math.min(1, b.posX))
        : undefined;
  const posY =
    b.posY === null
      ? null
      : typeof b.posY === "number" && Number.isFinite(b.posY)
        ? Math.max(0, Math.min(1, b.posY))
        : undefined;
  const posZ =
    typeof b.posZ === "number" && Number.isFinite(b.posZ) ? Math.round(b.posZ) : undefined;

  if (
    contentMdx === undefined &&
    tagIds === undefined &&
    deskId === undefined &&
    posX === undefined &&
    posY === undefined &&
    posZ === undefined
  ) {
    return Response.json(
      { error: "contentMdx, tagIds, deskId or position required" },
      { status: 400 }
    );
  }

  const existing = await prisma.haze.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

  if (deskId !== undefined) {
    const deskExists = await prisma.hazeDesk.findUnique({ where: { id: deskId }, select: { id: true } });
    if (!deskExists) return Response.json({ error: "Desk not found" }, { status: 404 });
  }

  // G4: filtrar contra tags existentes antes de crear links.
  let tagIdsToLink = tagIds;
  if (tagIds !== undefined && tagIds.length > 0) {
    const found = await prisma.tag.findMany({ where: { id: { in: tagIds } }, select: { id: true } });
    const existingTagIds = new Set(found.map((t) => t.id));
    tagIdsToLink = tagIds.filter((id) => existingTagIds.has(id));
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (tagIdsToLink !== undefined) {
      const prevTags = await tx.hazeTag.findMany({
        where: { hazeId: id },
        select: { tagId: true, source: true },
      });
      const prevSourceById = new Map(prevTags.map((pt) => [pt.tagId, pt.source]));
      const nextSet = new Set(tagIdsToLink);

      // Record dismissals for any previously auto-assigned tags that the user unlinked.
      const dismissedAutoIds = prevTags
        .filter((pt) => pt.source === "auto" && !nextSet.has(pt.tagId))
        .map((pt) => pt.tagId);
      if (dismissedAutoIds.length > 0) {
        await tx.hazeTagDismissal.createMany({
          data: dismissedAutoIds.map((tagId) => ({ hazeId: id, tagId })),
          skipDuplicates: true,
        });
      }

      // Clear dismissal if user explicitly re-adds a tag manually.
      const addedTagIds = tagIdsToLink.filter((tagId) => !prevSourceById.has(tagId));
      if (addedTagIds.length > 0) {
        await tx.hazeTagDismissal.deleteMany({
          where: { hazeId: id, tagId: { in: addedTagIds } },
        });
      }

      await tx.hazeTag.deleteMany({ where: { hazeId: id } });
      if (tagIdsToLink.length > 0) {
        await tx.hazeTag.createMany({
          data: tagIdsToLink.map((tagId) => ({
            hazeId: id,
            tagId,
            source: prevSourceById.get(tagId) ?? ("manual" as const),
          })),
        });
      }
    }
    const deskChanged = deskId !== undefined && deskId !== existing.deskId;
    const updatedRow = await tx.haze.update({
      where: { id },
      data: {
        ...(contentMdx !== undefined ? { contentMdx } : {}),
        ...(deskId !== undefined ? { deskId } : {}),
        ...(posX !== undefined ? { posX } : deskChanged ? { posX: null } : {}),
        ...(posY !== undefined ? { posY } : deskChanged ? { posY: null } : {}),
        ...(posZ !== undefined ? { posZ } : deskChanged ? { posZ: 0 } : {}),
      },
      include: { hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } } },
    });
    if (deskId !== undefined && deskId !== existing.deskId) {
      await cleanupEmptyDesks(tx);
    }
    return updatedRow;
  });

  if (contentMdx !== undefined) {
    scheduleHazeLinkPreviewRefresh(id, contentMdx, existing.linkPreview);
    if (contentMdx !== existing.contentMdx) {
      scheduleHazeAutoTag(id);
    }
  }

  return Response.json(toRow(updated));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const h = await prisma.haze.findUnique({
    where: { id },
    include: { hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } } },
  });
  if (!h) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(toRow(h));
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const existing = await prisma.haze.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Not found" }, { status: 404 });
  const atts = await prisma.attachment.findMany({
    where: { hazeId: id },
    select: { storageKey: true },
  });
  await prisma.$transaction(async (tx) => {
    await tx.haze.delete({ where: { id } });
    await cleanupEmptyDesks(tx);
  });
  await cleanupStorageKeysBestEffort(atts.map((a) => a.storageKey));
  return Response.json({ ok: true });
}
