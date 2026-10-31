import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await _req.json();
  } catch {
    body = undefined;
  }

  const title = (body as { title?: unknown } | undefined)?.title;
  if (title !== undefined && (typeof title !== "string" || title.trim().length === 0)) {
    return Response.json({ error: "title must be a non-empty string" }, { status: 400 });
  }

  const last = await prisma.document.findFirst({
    where: { projectId: project.id, parentId: null },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const doc = await prisma.document.create({
    data: {
      title: title !== undefined ? title.trim() : "Nuevo documento",
      projectId: project.id,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  return Response.json(doc, { status: 201 });
}
