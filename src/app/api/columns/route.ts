import { prisma } from "@/lib/prisma";
import { validateColumnName } from "./lib";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validation = validateColumnName((body as { name?: unknown })?.name);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  const last = await prisma.column.findFirst({
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  const column = await prisma.column.create({
    data: { name: validation.name, sortOrder: (last?.sortOrder ?? -1) + 1 },
  });

  return Response.json(column, { status: 201 });
}
