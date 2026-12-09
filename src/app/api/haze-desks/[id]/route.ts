import { prisma } from "@/lib/prisma";
import { normalizeDeskName } from "@/lib/hazeDesks";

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

  const b = body as { name?: unknown; resetLayout?: unknown };
  const hasName = "name" in b;
  const resetLayout = b.resetLayout === true;

  const updated = await prisma.$transaction(async (tx) => {
    if (resetLayout) {
      await tx.haze.updateMany({
        where: { deskId: id },
        data: { posX: null, posY: null, posZ: 0 },
      });
    }
    if (hasName) {
      const name = normalizeDeskName(b.name);
      return tx.hazeDesk.update({
        where: { id },
        data: { name },
        include: { _count: { select: { hazes: true } } },
      });
    }
    return tx.hazeDesk.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { hazes: true } } },
    });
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
