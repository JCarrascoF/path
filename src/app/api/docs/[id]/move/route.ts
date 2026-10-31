import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { newParentId, newSortOrder } = body as {
    newParentId?: unknown;
    newSortOrder?: unknown;
  };

  if (newParentId !== undefined && newParentId !== null && typeof newParentId !== "string") {
    return Response.json({ error: "newParentId must be a string or null" }, { status: 400 });
  }
  if (newSortOrder !== undefined && (typeof newSortOrder !== "number" || !Number.isInteger(newSortOrder))) {
    return Response.json({ error: "newSortOrder must be an integer" }, { status: 400 });
  }

  const targetParentId =
    newParentId === null ? null : typeof newParentId === "string" ? newParentId : doc.parentId;

  if (targetParentId === doc.id) {
    return Response.json({ error: "Cannot move a document inside itself" }, { status: 409 });
  }

  if (targetParentId && targetParentId !== doc.parentId) {
    const targetParent = await prisma.document.findUnique({ where: { id: targetParentId } });
    if (!targetParent) {
      return Response.json({ error: "Target parent not found" }, { status: 404 });
    }
    if (targetParent.projectId !== doc.projectId) {
      return Response.json(
        { error: "Cannot move document into another project" },
        { status: 409 }
      );
    }
    // Asegura que el destino no sea el propio doc ni de su descendencia:
    // recorre ascendente desde el destino hasta la raíz del árbol.
    let isDescendant = false;
    let current: string | null = targetParentId;
    const seen = new Set<string>();
    while (current && !isDescendant) {
      if (seen.has(current)) break;
      seen.add(current);
      if (current === doc.id) {
        isDescendant = true;
        break;
      }
      const row: { parentId: string | null } | null = await prisma.document.findUnique({
        where: { id: current },
        select: { parentId: true },
      });
      current = row?.parentId ?? null;
    }
    if (isDescendant) {
      return Response.json(
        { error: "Cannot move a document into its own subtree" },
        { status: 409 }
      );
    }
  }

  const siblings = await prisma.document.findMany({
    where: { parentId: targetParentId, projectId: doc.projectId },
    select: { id: true, sortOrder: true },
    orderBy: { sortOrder: "asc" },
  });

  const currentIndex = siblings.findIndex((s) => s.id === doc.id);
  const changingParent = targetParentId !== doc.parentId;
  if (currentIndex === -1 && !changingParent) {
    return Response.json({ error: "Document not found in target hierarchy" }, { status: 404 });
  }

  const rest = siblings.filter((s) => s.id !== doc.id);

  // Posición final del doc dentro de `rest` (índice 0..rest.length).
  let targetIndex: number;

  if (typeof newSortOrder === "number") {
    if (newSortOrder < 0 || newSortOrder > rest.length) {
      return Response.json(
        { error: "newSortOrder out of range" },
        { status: 400 }
      );
    }
    targetIndex = newSortOrder;
  } else if (currentIndex === -1) {
    targetIndex = rest.length; // cambio de padre sin posición: se inserta al final
  } else if (currentIndex === 0) {
    targetIndex = 0; // ya está al inicio: sin cambio
  } else {
    targetIndex = currentIndex - 1; // avanza un puesto
  }

  rest.splice(targetIndex, 0, { id: doc.id, sortOrder: 0 });

  // Si cambia de padre, también reindexa la lista de origen para dejarla compacta.
  const sourceUpdates: { id: string; sortOrder: number }[] = [];
  if (changingParent) {
    const sourceSiblings = await prisma.document.findMany({
      where: { parentId: doc.parentId, projectId: doc.projectId },
      select: { id: true },
      orderBy: { sortOrder: "asc" },
    });
    sourceSiblings
      .filter((s) => s.id !== doc.id)
      .forEach((s, i) => sourceUpdates.push({ id: s.id, sortOrder: i }));
  }

  await prisma.$transaction([
    ...rest.map((u, i) =>
      prisma.document.update({ where: { id: u.id }, data: { sortOrder: i } })
    ),
    ...sourceUpdates.map((u) =>
      prisma.document.update({ where: { id: u.id }, data: { sortOrder: u.sortOrder } })
    ),
    ...(targetParentId !== doc.parentId
      ? [prisma.document.update({ where: { id: doc.id }, data: { parentId: targetParentId } })]
      : []),
  ]);

  return Response.json({ ok: true });
}
