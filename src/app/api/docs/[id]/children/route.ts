import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  const parent = await prisma.document.findUnique({ where: { id } });
  if (!parent) {
    return Response.json({ error: "Parent document not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = undefined;
  }

  const title = (body as { title?: unknown } | undefined)?.title;
  if (title !== undefined && (typeof title !== "string" || title.trim().length === 0)) {
    return Response.json({ error: "title must be a non-empty string" }, { status: 400 });
  }

  const last = await prisma.document.findFirst({
    where: { parentId: parent.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const doc = await prisma.document.create({
    data: {
      title: title !== undefined ? title.trim() : "Nuevo documento",
      projectId: parent.projectId,
      parentId: parent.id,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  return Response.json(doc, { status: 201 });
}
