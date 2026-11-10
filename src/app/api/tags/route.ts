import { prisma } from "@/lib/prisma";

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
  const lower = typeof name === "string" ? name.toLowerCase().trim() : "";

  if (!lower) {
    return Response.json({ error: "name is required" }, { status: 400 });
  }

  if (lower.length > 50) {
    return Response.json({ error: "name must be <= 50 chars" }, { status: 400 });
  }

  const existing = await prisma.tag.findFirst({
    where: { name: { equals: lower } },
  });

  if (existing) {
    return Response.json({ id: existing.id, name: existing.name }, { status: 200 });
  }

  const tag = await prisma.tag.create({ data: { name: lower } });
  return Response.json({ id: tag.id, name: tag.name }, { status: 201 });
}
