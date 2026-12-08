import { prisma } from "@/lib/prisma";
import { isValidTagColor } from "@/lib/tagColors";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const color = (body as { color?: unknown })?.color;
  if (color !== null && !isValidTagColor(color)) {
    return Response.json({ error: "Invalid tag color" }, { status: 400 });
  }

  const existing = await prisma.tag.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const updated = await prisma.tag.update({
    where: { id },
    data: { color },
    select: { id: true, name: true, color: true },
  });

  return Response.json(updated);
}
