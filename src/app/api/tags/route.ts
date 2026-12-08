import { prisma } from "@/lib/prisma";
import { validateTagName } from "./lib";
import { isValidTagColor } from "@/lib/tagColors";

export async function GET() {
  const tags = await prisma.tag.findMany({
    select: { id: true, name: true, color: true },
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
  const rawColor = (body as { color?: unknown })?.color;
  if (rawColor !== undefined && rawColor !== null && !isValidTagColor(rawColor)) {
    return Response.json({ error: "Invalid tag color" }, { status: 400 });
  }

  const validation = validateTagName(name);
  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }
  const lower = validation.name.toLowerCase();

  const existing = await prisma.tag.findFirst({
    where: { name: { equals: lower } },
    select: { id: true, name: true, color: true },
  });

  if (existing) {
    return Response.json(existing, { status: 200 });
  }

  const tag = await prisma.tag.create({
    data: { name: validation.name, color: rawColor ?? null },
    select: { id: true, name: true, color: true },
  });
  return Response.json(tag, { status: 201 });
}
