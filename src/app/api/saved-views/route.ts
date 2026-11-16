import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { parseSavedViewBody, type SavedViewCriteria } from "./lib";

type SavedViewRow = { id: string; name: string; criteria: Prisma.JsonValue };

/** Forma pública de una vista: `criteria` siempre con las cuatro claves. */
export function serializeSavedView(view: SavedViewRow) {
  const criteria = (view.criteria ?? {}) as Partial<SavedViewCriteria>;
  return {
    id: view.id,
    name: view.name,
    criteria: {
      tagIds: criteria.tagIds ?? [],
      text: criteria.text ?? "",
      order: criteria.order ?? "manual",
      includeArchived: criteria.includeArchived ?? false,
    } satisfies SavedViewCriteria,
  };
}

/** Vistas guardadas, de la más antigua a la más reciente (filtering.md §2). */
export async function GET() {
  const views = await prisma.savedView.findMany({
    select: { id: true, name: true, criteria: true },
    orderBy: { createdAt: "asc" },
  });
  return Response.json(views.map(serializeSavedView));
}

/** Crea una vista. Un nombre vacío no se guarda (filtering.md R11). */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseSavedViewBody(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  const missing = await prisma.tag.count({
    where: { id: { in: parsed.criteria.tagIds } },
  });
  if (missing !== parsed.criteria.tagIds.length) {
    return Response.json({ error: "Unknown tag" }, { status: 400 });
  }

  const view = await prisma.savedView.create({
    data: { name: parsed.name, criteria: parsed.criteria },
    select: { id: true, name: true, criteria: true },
  });

  return Response.json(serializeSavedView(view), { status: 201 });
}
