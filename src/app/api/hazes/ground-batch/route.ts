import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupEmptyDesks } from "@/lib/hazeDesks";
import { deriveDocFromHaze } from "@/lib/hazeToDoc";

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

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as { hazeIds?: unknown; projectId?: string; projectName?: string };
  if (!Array.isArray(b.hazeIds) || b.hazeIds.length === 0) {
    return Response.json({ error: "hazeIds must be a non-empty array" }, { status: 400 });
  }
  const hazeIds = (b.hazeIds as unknown[]).filter((x) => typeof x === "string") as string[];

  try {
    const docIds: string[] = await prisma.$transaction(async (tx) => {
      const project = await findOrCreateProject(tx, b);

      const ids: string[] = [];
      for (const id of hazeIds) {
        const haze = await tx.haze.findUnique({
          where: { id },
          include: { hazeTags: true },
        });
        if (!haze) throw Object.assign(new Error(`Haze ${id} not found`), { status: 404 });
        const { title, contentMdx } = deriveDocFromHaze(haze.contentMdx);
        const doc = await tx.document.create({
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
          data: { hazeId: null, documentId: doc.id },
        });
        await tx.haze.delete({ where: { id } });
        ids.push(doc.id);
      }
      await cleanupEmptyDesks(tx);
      return ids;
    });

    return Response.json({ docIds }, { status: 200 });
  } catch (e) {
    const err = e as { status?: number; message?: string };
    if (err.status) return Response.json({ error: err.message }, { status: err.status });
    throw e;
  }
}
