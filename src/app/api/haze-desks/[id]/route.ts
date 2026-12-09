import { prisma } from "@/lib/prisma";

function normalizeDeskName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : null;
}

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

  const existing = await prisma.hazeDesk.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Desk not found" }, { status: 404 });

  const name = normalizeDeskName((body as { name?: unknown })?.name);
  const updated = await prisma.hazeDesk.update({
    where: { id },
    data: { name },
    include: { _count: { select: { hazes: true } } },
  });

  return Response.json({
    id: updated.id,
    name: updated.name ?? null,
    order: updated.order,
    hazeCount: updated._count.hazes,
  });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const total = await prisma.hazeDesk.count();
  if (total <= 1) {
    return Response.json({ error: "Cannot delete the only desk" }, { status: 400 });
  }
  const desk = await prisma.hazeDesk.findUnique({
    where: { id },
    include: { _count: { select: { hazes: true } } },
  });
  if (!desk) return Response.json({ error: "Desk not found" }, { status: 404 });
  if (desk._count.hazes > 0) {
    return Response.json({ error: "Desk is not empty" }, { status: 400 });
  }
  await prisma.hazeDesk.delete({ where: { id } });
  return Response.json({ ok: true });
}
