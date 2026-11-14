import { prisma } from "@/lib/prisma";
import { validateTagName } from "./lib";

export async function GET() {
  const tags = await prisma.tag.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return Response.json(tags);
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = (body as { name?: unknown })?.name;
  const validation = validateTagName(name);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }
  const lower = validation.name.toLowerCase();

  const existing = await prisma.tag.findFirst({
    where: { name: { equals: lower } },
  });

  if (existing) {
    return Response.json({ id: existing.id, name: existing.name }, { status: 200 });
  }

  const tag = await prisma.tag.create({ data: { name: validation.name } });
  return Response.json({ id: tag.id, name: tag.name }, { status: 201 });
}
