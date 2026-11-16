import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const PRIORITIES = ["low", "medium", "high"] as const;

const cardInclude = {
  cardTags: { include: { tag: { select: { id: true, name: true } } } },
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

  const { title, descriptionMdx, priority, dueDate, tagIds } = body as {
    title?: unknown;
    descriptionMdx?: unknown;
    priority?: unknown;
    dueDate?: unknown;
    tagIds?: unknown;
  };

  const data: {
    title?: string;
    descriptionMdx?: string;
    priority?: "low" | "medium" | "high" | null;
    dueDate?: Date | null;
  } = {};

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
    return Response.json(updated);
  }

  if (Object.keys(data).length === 0) {
    return Response.json({ error: "No updatable field provided" }, { status: 400 });
  }

  const updated = await prisma.card.update({
    where: { id: card.id },
    data,
    include: cardInclude,
  });
  return Response.json(updated);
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
