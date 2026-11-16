import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/** Reordena las columnas: `position` es el índice final (board.md R4). */
export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const column = await prisma.column.findUnique({ where: { id } });
  if (!column) {
    return Response.json({ error: "Column not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const position = (body as { position?: unknown })?.position;
  if (typeof position !== "number" || !Number.isInteger(position)) {
    return Response.json({ error: "position must be an integer" }, { status: 400 });
  }

  const columns = await prisma.column.findMany({
    select: { id: true },
    orderBy: { sortOrder: "asc" },
  });
  const rest = columns.filter((c) => c.id !== column.id);
  if (position < 0 || position > rest.length) {
    return Response.json({ error: "position out of range" }, { status: 400 });
  }

  rest.splice(position, 0, { id: column.id });

  await prisma.$transaction(
    rest.map((c, index) =>
      prisma.column.update({ where: { id: c.id }, data: { sortOrder: index } })
    )
  );

  const updated = await prisma.column.findUnique({ where: { id: column.id } });
  return Response.json(updated);
}
