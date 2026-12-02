import { prisma } from "@/lib/prisma";

function toPlainExcerpt(contentMdx: string, maxLen = 140): string {
  const clean = contentMdx
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trimEnd()}…`;
}

export async function GET() {
  const [recentRaw, projectsRaw] = await Promise.all([
    prisma.document.findMany({
      take: 4,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        contentMdx: true,
        projectId: true,
        updatedAt: true,
        project: { select: { name: true } },
      },
    }),
    prisma.project.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { docs: true } },
        docs: {
          take: 1,
          orderBy: { updatedAt: "desc" },
          select: { id: true, updatedAt: true },
        },
      },
    }),
  ]);

  const recentDocs = recentRaw.map((d) => ({
    id: d.id,
    title: d.title,
    projectId: d.projectId,
    projectName: d.project.name,
    updatedAt: d.updatedAt.toISOString(),
    excerpt: toPlainExcerpt(d.contentMdx),
  }));

  const projects = projectsRaw
    .map((p) => {
      const latestDoc = p.docs[0] ?? null;
      const lastActivityAt = (latestDoc?.updatedAt ?? p.updatedAt).toISOString();
      return {
        id: p.id,
        name: p.name,
        docCount: p._count.docs,
        lastActivityAt,
        latestDocId: latestDoc?.id ?? null,
      };
    })
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());

  return Response.json({ recentDocs, projects });
}
