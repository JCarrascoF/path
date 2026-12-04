import { prisma } from "@/lib/prisma";
import { validateDocContentMdx } from "@/lib/docContentValidation";
import { cleanupStorageKeysBestEffort, findDocumentSubtreeStorageKeys } from "@/lib/attachments-db";

type Params = { params: Promise<{ id: string }> };

/** Devuelve un documento por id (usado por el enlace profundo `?doc=`, R7). */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }
  return Response.json(doc);
}

export async function PUT(req: Request, { params }: Params) {
  const { id } = await params;
  const existing = await prisma.document.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { title, contentMdx, showSubdocs } = body as {
    title?: unknown;
    contentMdx?: unknown;
    showSubdocs?: unknown;
  };
  if (title !== undefined && (typeof title !== "string" || title.trim().length === 0)) {
    return Response.json({ error: "title must be a non-empty string" }, { status: 400 });
  }
  if (contentMdx !== undefined && typeof contentMdx !== "string") {
    return Response.json({ error: "contentMdx must be a string" }, { status: 400 });
  }
  if (typeof contentMdx === "string") {
    const validation = validateDocContentMdx(contentMdx);
    if (!validation.ok) {
      return Response.json({ error: validation.error }, { status: 400 });
    }
  }
  if (showSubdocs !== undefined && typeof showSubdocs !== "boolean") {
    return Response.json({ error: "showSubdocs must be a boolean" }, { status: 400 });
  }

  const updated = await prisma.document.update({
    where: { id: existing.id },
    data: {
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(contentMdx !== undefined ? { contentMdx } : {}),
      ...(showSubdocs !== undefined ? { showSubdocs } : {}),
    },
  });

  return Response.json(updated);
}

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

  const { projectId } = body as { projectId?: unknown };
  if (typeof projectId !== "string") {
    return Response.json({ error: "projectId must be a string" }, { status: 400 });
  }

  const target = await prisma.project.findUnique({ where: { id: projectId } });
  if (!target) {
    return Response.json({ error: "Target project not found" }, { status: 404 });
  }

  if (projectId === doc.projectId) {
    return Response.json({ ok: true, doc });
  }

  // El doc se inserta al final de la raíz del proyecto destino (R27 de doc-tree.md).
  const roots = await prisma.document.findMany({
    where: { projectId, parentId: null },
    select: { id: true, sortOrder: true },
    orderBy: { sortOrder: "asc" },
  });

  await prisma.$transaction([
    prisma.document.update({
      where: { id: doc.id },
      data: { projectId, parentId: null, sortOrder: roots.length },
    }),
    ...roots.map((r, i) =>
      prisma.document.update({
        where: { id: r.id },
        data: { sortOrder: i },
      })
    ),
  ]);

  const updated = await prisma.document.findUnique({ where: { id: doc.id } });
  return Response.json({ ok: true, doc: updated });
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const existing = await prisma.document.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }
  const keys = await findDocumentSubtreeStorageKeys(existing.id);
  await prisma.document.delete({ where: { id: existing.id } });
  await cleanupStorageKeysBestEffort(keys);
  return new Response(null, { status: 204 });
}
