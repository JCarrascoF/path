import { prisma } from "@/lib/prisma";
import { ensureDefaultDesk } from "@/lib/hazeDesks";

function normalizeDeskName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET() {
  await ensureDefaultDesk();
  const desks = await prisma.hazeDesk.findMany({
    orderBy: { order: "asc" },
    include: { _count: { select: { hazes: true } } },
  });
  return Response.json(
    desks.map((d) => ({
      id: d.id,
      name: d.name ?? null,
      order: d.order,
      hazeCount: d._count.hazes,
    }))
  );
}

export async function POST(req: Request) {
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // Allow empty body
  }

  const name = normalizeDeskName((body as { name?: unknown })?.name);
  const last = await prisma.hazeDesk.findFirst({
    orderBy: { order: "desc" },
    select: { order: true },
  });
  const nextOrder = (last?.order ?? -1) + 1;

  const desk = await prisma.hazeDesk.create({
    data: { name, order: nextOrder },
  });

  return Response.json(
    { id: desk.id, name: desk.name ?? null, order: desk.order, hazeCount: 0 },
    { status: 201 }
  );
}
