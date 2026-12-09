import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";
import { deriveDocFromHaze } from "@/lib/hazeToDoc";

type Params = { params: Promise<{ id: string }> };

async function findOrCreateProject(
  tx: Prisma.TransactionClient,
  body: { projectId?: string; projectName?: string }
) {
  if (body.projectId) {
    const p = await tx.project.findUnique({ where: { id: body.projectId } });
    if (!p) throw Object.assign(new Error("Project not found"), { status: 404 });
    return p;
  }
  if (body.projectName) {
    const name = body.projectName.trim();
    if (!name) throw Object.assign(new Error("projectName cannot be empty"), { status: 400 });
    const existing = await tx.project.findFirst({
      where: { name: { equals: name, mode: "insensitive" as const } },
    });
    if (existing) return existing;
    return tx.project.create({ data: { name } });
  }
  throw Object.assign(new Error("projectId or projectName required"), { status: 400 });
}

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { projectId?: string; projectName?: string };

  try {
    const doc = await prisma.$transaction(async (tx) => {
      const haze = await tx.haze.findUnique({
        where: { id },
        include: { hazeTags: true },
      });
      if (!haze) throw Object.assign(new Error("Haze not found"), { status: 404 });

      const project = await findOrCreateProject(tx, b);
      const { title, contentMdx } = deriveDocFromHaze(haze.contentMdx);

      const created = await tx.document.create({
        data: {
          title,
          contentMdx,
          projectId: project.id,
          parentId: null,
          docTags: {
            create: haze.hazeTags.map((ht) => ({ tagId: ht.tagId })),
          },
        },
      });

      await tx.attachment.updateMany({
        where: { hazeId: id },
        data: { hazeId: null, documentId: created.id },
      });

      await tx.haze.delete({ where: { id } });
      await cleanupEmptyDesks(tx);

      return created;
    });

    return Response.json({ docId: doc.id }, { status: 200 });
  } catch (e) {
    const err = e as { status?: number; message?: string };
    if (err.status) return Response.json({ error: err.message }, { status: err.status });
    throw e;
  }
}
