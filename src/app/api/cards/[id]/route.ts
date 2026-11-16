import { prisma } from "@/lib/prisma";
import { serializeCard } from "../lib";

type Params = { params: Promise<{ id: string }> };

const PRIORITIES = ["low", "medium", "high"] as const;

/**
 * Card por id con su columna. Lo consume el bloque `<Task>` del documento para
 * pintar datos vivos sin copiarlos en el MDX (ground/spec/doc-tasks.md R9).
 */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({
    where: { id },
    include: { ...cardInclude, column: { select: { id: true, name: true, isDone: true } } },
  });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }
  return Response.json(serializeCard(card));
}

const cardInclude = {
  cardTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { title, descriptionMdx, priority, dueDate, tagIds, sourceDocumentId } =
    body as {
      title?: unknown;
      descriptionMdx?: unknown;
      priority?: unknown;
      dueDate?: unknown;
      tagIds?: unknown;
      sourceDocumentId?: unknown;
    };

  const data: {
    title?: string;
    descriptionMdx?: string;
    priority?: "low" | "medium" | "high" | null;
    dueDate?: Date | null;
    sourceDocumentId?: string;
  } = {};

  if (sourceDocumentId !== undefined) {
    if (typeof sourceDocumentId !== "string") {
      return Response.json(
        { error: "sourceDocumentId must be a string" },
        { status: 400 }
      );
    }
    // El origen se fija una sola vez y no cambia (card-detail.md R10,
    // functional.md §2.4).
    if (card.sourceDocumentId) {
      return Response.json(
        { error: "Source document is already set and cannot be changed" },
        { status: 409 }
      );
    }
    const doc = await prisma.document.findUnique({ where: { id: sourceDocumentId } });
    if (!doc) {
      return Response.json({ error: "Source document not found" }, { status: 404 });
    }
    data.sourceDocumentId = sourceDocumentId;
  }

  if (title !== undefined) {
    if (typeof title !== "string") {
      return Response.json({ error: "title must be a string" }, { status: 400 });
    }
    data.title = title.trim();
  }

  if (descriptionMdx !== undefined) {
    if (typeof descriptionMdx !== "string") {
      return Response.json({ error: "descriptionMdx must be a string" }, { status: 400 });
    }
    data.descriptionMdx = descriptionMdx;
  }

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
    if (dueDate === null) {
      data.dueDate = null;
    } else if (typeof dueDate !== "string" || Number.isNaN(Date.parse(dueDate))) {
      return Response.json(
        { error: "dueDate must be an ISO date string or null" },
        { status: 400 }
      );
    } else {
      data.dueDate = new Date(dueDate);
    }
  }

  if (tagIds !== undefined) {
    if (!Array.isArray(tagIds) || tagIds.some((t) => typeof t !== "string")) {
      return Response.json({ error: "tagIds must be a string array" }, { status: 400 });
    }
    const unique = Array.from(new Set(tagIds as string[]));
    const found = await prisma.tag.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      return Response.json({ error: "Some tags do not exist" }, { status: 404 });
    }

    const operations = [
      prisma.cardTag.deleteMany({ where: { cardId: card.id } }),
      ...unique.map((tagId) =>
        prisma.cardTag.create({ data: { cardId: card.id, tagId } })
      ),
      prisma.card.update({ where: { id: card.id }, data }),
    ];
    await prisma.$transaction(operations);

    const updated = await prisma.card.findUnique({
      where: { id: card.id },
      include: cardInclude,
    });
    return Response.json(updated ? serializeCard(updated) : updated);
  }

  if (Object.keys(data).length === 0) {
    return Response.json({ error: "No updatable field provided" }, { status: 400 });
  }

  const updated = await prisma.card.update({
    where: { id: card.id },
    data,
    include: cardInclude,
  });
  return Response.json(serializeCard(updated));
}

/** Borrado definitivo: solo desde la vista de archivadas (board.md R14). */
export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const card = await prisma.card.findUnique({ where: { id } });
  if (!card) {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }
  if (!card.archivedAt) {
    return Response.json(
      { error: "Only archived cards can be deleted" },
      { status: 409 }
    );
  }

  await prisma.card.delete({ where: { id: card.id } });
  return Response.json({ ok: true });
}
