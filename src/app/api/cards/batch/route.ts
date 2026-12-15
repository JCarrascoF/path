import { prisma } from "@/lib/prisma";
import { cleanupStorageKeysBestEffort } from "@/lib/attachments-db";
import { parseOptionalDueDate } from "@/lib/domain";
import { columnReindexOperations, serializeCard } from "../lib";

const ACTIONS = ["archive", "unarchive", "delete"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

const cardInclude = {
  cardTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

/** Acciones de ciclo de vida en bloque sobre cards seleccionadas (board.md R14–R15). */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { ids, action } = body as { ids?: unknown; action?: unknown };

  if (!Array.isArray(ids) || ids.length === 0 || ids.some((i) => typeof i !== "string")) {
    return Response.json({ error: "ids must be a non-empty string array" }, { status: 400 });
  }
  if (typeof action !== "string" || !ACTIONS.includes(action as (typeof ACTIONS)[number])) {
    return Response.json(
      { error: "action must be archive, unarchive or delete" },
      { status: 400 }
    );
  }

  const cardIds = Array.from(new Set(ids as string[]));
  const cards = await prisma.card.findMany({
    where: { id: { in: cardIds } },
    select: { id: true, archivedAt: true, columnId: true },
  });
  if (cards.length !== cardIds.length) {
    return Response.json({ error: "Some cards do not exist" }, { status: 404 });
  }

  if (action === "delete") {
    const atts = await prisma.attachment.findMany({
      where: { cardId: { in: cardIds } },
      select: { storageKey: true },
    });
    const activeColumns = Array.from(
      new Set(cards.filter((c) => !c.archivedAt).map((c) => c.columnId))
    );
    const result = await prisma.card.deleteMany({ where: { id: { in: cardIds } } });
    await cleanupStorageKeysBestEffort(atts.map((a) => a.storageKey));
    for (const columnId of activeColumns) {
      await prisma.$transaction(await columnReindexOperations(columnId));
    }
    return Response.json({ ok: true, count: result.count });
  }

  if (action === "unarchive") {
    const columns = Array.from(
      new Set(cards.filter((c) => c.archivedAt !== null).map((c) => c.columnId))
    );
    const result = await prisma.card.updateMany({
      where: { id: { in: cardIds }, archivedAt: { not: null } },
      data: { archivedAt: null },
    });
    for (const columnId of columns) {
      await prisma.$transaction(await columnReindexOperations(columnId));
    }
    return Response.json({ ok: true, count: result.count });
  }

  // Archivar en bloque no toca `completedAt` (R13).
  const columns = Array.from(
    new Set(cards.filter((c) => !c.archivedAt).map((c) => c.columnId))
  );
  const result = await prisma.card.updateMany({
    where: { id: { in: cardIds }, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  for (const columnId of columns) {
    await prisma.$transaction(await columnReindexOperations(columnId));
  }

  return Response.json({ ok: true, count: result.count });
}

/** Edición atómica en bloque de prioridad, fecha límite y tags (board.md R15). */
export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { ids, priority, dueDate, addTagIds, removeTagIds } = body as {
    ids?: unknown;
    priority?: unknown;
    dueDate?: unknown;
    addTagIds?: unknown;
    removeTagIds?: unknown;
  };

  if (!Array.isArray(ids) || ids.length === 0 || ids.some((i) => typeof i !== "string")) {
    return Response.json({ error: "ids must be a non-empty string array" }, { status: 400 });
  }

  const data: {
    priority?: "low" | "medium" | "high" | null;
    dueDate?: Date | null;
  } = {};

  if (priority !== undefined) {
    if (priority === null) {
      data.priority = null;
    } else if (
      typeof priority !== "string" ||
      !PRIORITIES.includes(priority as (typeof PRIORITIES)[number])
    ) {
      return Response.json(
        { error: "priority must be low, medium, high or null" },
        { status: 400 }
      );
    } else {
      data.priority = priority as (typeof PRIORITIES)[number];
    }
  }

  if (dueDate !== undefined) {
    const parsed =
      dueDate === null || typeof dueDate === "string"
        ? parseOptionalDueDate(dueDate)
        : ({ provided: true, invalid: true } as const);
    if (parsed.provided && parsed.invalid) {
      return Response.json(
        { error: "dueDate must be an ISO date string or null" },
        { status: 400 }
      );
    }
    data.dueDate = parsed.value;
  }

  let addTags: string[] | undefined;
  if (addTagIds !== undefined) {
    if (!Array.isArray(addTagIds) || addTagIds.some((t) => typeof t !== "string")) {
      return Response.json({ error: "addTagIds must be a string array" }, { status: 400 });
    }
    addTags = Array.from(new Set(addTagIds as string[]));
  }

  let removeTags: string[] | undefined;
  if (removeTagIds !== undefined) {
    if (!Array.isArray(removeTagIds) || removeTagIds.some((t) => typeof t !== "string")) {
      return Response.json({ error: "removeTagIds must be a string array" }, { status: 400 });
    }
    removeTags = Array.from(new Set(removeTagIds as string[]));
  }

  const hasFieldUpdate = Object.keys(data).length > 0;
  const hasTagUpdate = (addTags?.length ?? 0) > 0 || (removeTags?.length ?? 0) > 0;
  if (!hasFieldUpdate && !hasTagUpdate) {
    return Response.json({ error: "No updatable field provided" }, { status: 400 });
  }

  const cardIds = Array.from(new Set(ids as string[]));
  const cards = await prisma.card.findMany({
    where: { id: { in: cardIds } },
    select: { id: true },
  });
  if (cards.length !== cardIds.length) {
    return Response.json({ error: "Some cards do not exist" }, { status: 404 });
  }

  if (addTags && addTags.length > 0) {
    const found = await prisma.tag.findMany({
      where: { id: { in: addTags } },
      select: { id: true },
    });
    if (found.length !== addTags.length) {
      return Response.json({ error: "Some tags do not exist" }, { status: 404 });
    }
  }

  const ops = [];
  if (hasFieldUpdate) {
    ops.push(prisma.card.updateMany({ where: { id: { in: cardIds } }, data }));
  }
  if (removeTags && removeTags.length > 0) {
    ops.push(
      prisma.cardTag.deleteMany({
        where: { cardId: { in: cardIds }, tagId: { in: removeTags } },
      })
    );
  }
  if (addTags && addTags.length > 0) {
    ops.push(
      prisma.cardTag.createMany({
        data: cardIds.flatMap((cardId) => addTags.map((tagId) => ({ cardId, tagId }))),
        skipDuplicates: true,
      })
    );
  }

  await prisma.$transaction(ops);

  const updated = await prisma.card.findMany({
    where: { id: { in: cardIds } },
    include: cardInclude,
  });
  return Response.json(updated.map(serializeCard));
}
