import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

/** Borra una vista guardada (filtering.md R10). No se renombra ni se edita (X3). */
export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const view = await prisma.savedView.findUnique({ where: { id } });
  if (!view) {
    return Response.json({ error: "Saved view not found" }, { status: 404 });
  }

  await prisma.savedView.delete({ where: { id: view.id } });
  return Response.json({ ok: true });
}
