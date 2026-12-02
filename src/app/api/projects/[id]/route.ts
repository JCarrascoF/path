import { prisma } from "@/lib/prisma";
import { cleanupStorageKeysBestEffort } from "@/lib/attachments-db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const project = await prisma.project.findUnique({
    where: { id },
    select: { id: true, name: true, createdAt: true, updatedAt: true },
  });
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  const docs = await prisma.document.findMany({
    where: { projectId: project.id },
    select: {
      id: true,
      title: true,
      contentMdx: true,
      parentId: true,
      sortOrder: true,
      showSubdocs: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { sortOrder: "asc" },
  });

  return Response.json({ ...project, docs });
}

export async function PUT(req: Request, { params }: Params) {
  const { id } = await params;
  const existing = await prisma.project.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = (body as { name?: unknown })?.name;
  if (name !== undefined) {
    if (typeof name !== "string" || name.trim().length === 0) {
      return Response.json({ error: "name must be a non-empty string" }, { status: 400 });
    }
    const updated = await prisma.project.update({
      where: { id },
      data: { name: name.trim() },
    });
    return Response.json(updated);
  }

  return Response.json(existing);
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const existing = await prisma.project.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }
  const atts = await prisma.attachment.findMany({
    where: { document: { projectId: id } },
    select: { storageKey: true },
  });
  await prisma.project.delete({ where: { id } });
  await cleanupStorageKeysBestEffort(atts.map((a) => a.storageKey));
  return new Response(null, { status: 204 });
}
