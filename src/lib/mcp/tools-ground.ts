import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { citedCardIds } from "@/lib/docTasks";
import { ALLOWED_JSX_HINT, validateDocContentMdx } from "@/lib/docContentValidation";
import { looksEscaped } from "@/lib/normalizePastedMarkdown";
import { prisma } from "@/lib/prisma";
import { errorResult, jsonResult } from "./responses";
import { nextDocumentSortOrder } from "./sort";
import { resolveTagIdsByNames } from "./tags";

const docSummaryInclude = {
  docTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

function serializeDocSummary(doc: {
  id: string;
  title: string;
  parentId: string | null;
  projectId: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  docTags: { tag: { id: string; name: string; color: string | null } }[];
}) {
  const { docTags, ...rest } = doc;
  return { ...rest, tags: docTags.map((dt) => dt.tag) };
}

export function registerGroundTools(server: McpServer) {
  server.registerTool(
    "list_projects",
    {
      description: "List all Ground projects.",
      inputSchema: {},
    },
    async () => {
      const projects = await prisma.project.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, createdAt: true, updatedAt: true },
      });
      return jsonResult({ projects });
    }
  );

  server.registerTool(
    "get_project_tree",
    {
      description: "Get the document tree for a Ground project (metadata only, without contentMdx).",
      inputSchema: {
        projectId: z.string().min(1),
      },
    },
    async ({ projectId }) => {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true, name: true, createdAt: true, updatedAt: true },
      });
      if (!project) return errorResult(`Project not found: ${projectId}`);

      const docs = await prisma.document.findMany({
        where: { projectId },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          title: true,
          parentId: true,
          projectId: true,
          sortOrder: true,
          createdAt: true,
          updatedAt: true,
          ...docSummaryInclude,
        },
      });
      return jsonResult({ project, docs: docs.map(serializeDocSummary) });
    }
  );

  server.registerTool(
    "read_doc",
    {
      description: "Read a Ground document including its full contentMdx and tags.",
      inputSchema: {
        docId: z.string().min(1),
      },
    },
    async ({ docId }) => {
      const doc = await prisma.document.findUnique({
        where: { id: docId },
        include: docSummaryInclude,
      });
      if (!doc) return errorResult(`Document not found: ${docId}`);

      const { docTags, ...rest } = doc;
      return jsonResult({ ...rest, tags: docTags.map((dt) => dt.tag) });
    }
  );

  server.registerTool(
    "create_project",
    {
      description: "Create a new Ground project.",
      inputSchema: {
        name: z.string().trim().min(1),
      },
    },
    async ({ name }) => {
      const project = await prisma.project.create({ data: { name } });
      return jsonResult(project);
    }
  );

  server.registerTool(
    "create_doc",
    {
      description:
        `Create a new Ground document inside a project. ${ALLOWED_JSX_HINT}`,
      inputSchema: {
        projectId: z.string().min(1),
        title: z.string().trim().min(1).optional(),
        contentMdx: z.string().optional(),
        parentId: z.string().min(1).nullable().optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async ({ projectId, title, contentMdx, parentId, tags }) => {
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      if (!project) return errorResult(`Project not found: ${projectId}`);

      if (parentId) {
        const parent = await prisma.document.findUnique({ where: { id: parentId } });
        if (!parent || parent.projectId !== projectId) {
          return errorResult(`Parent document not found in project: ${parentId}`);
        }
      }

      if (contentMdx !== undefined) {
        const validation = validateDocContentMdx(contentMdx);
        if (!validation.ok) {
          return errorResult(validation.error);
        }
      }

      let tagIds: string[] = [];
      if (tags && tags.length > 0) {
        try {
          tagIds = await resolveTagIdsByNames(tags);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : "Invalid tags");
        }
      }

      const doc = await prisma.document.create({
        data: {
          projectId,
          parentId: parentId ?? null,
          title: title ?? "Untitled",
          contentMdx: contentMdx ?? "",
          sortOrder: await nextDocumentSortOrder(projectId, parentId ?? null),
          docTags: tagIds.length > 0 ? { create: tagIds.map((tagId) => ({ tagId })) } : undefined,
        },
        include: docSummaryInclude,
      });

      const { docTags, ...rest } = doc;
      const warnings =
        contentMdx && looksEscaped(contentMdx)
          ? ["contentMdx appears to contain escaped Markdown"]
          : undefined;
      return jsonResult({
        ...rest,
        tags: docTags.map((dt) => dt.tag),
        ...(warnings ? { warnings } : {}),
      });
    }
  );

  server.registerTool(
    "update_doc",
    {
      description:
        `Update a Ground document. By default contentMdx is appended ("append"); use mode "replace" to overwrite. Replacing protects existing <Task> references unless force=true. ${ALLOWED_JSX_HINT}`,
      inputSchema: {
        docId: z.string().min(1),
        title: z.string().trim().min(1).optional(),
        contentMdx: z.string().optional(),
        mode: z.enum(["append", "replace"]).optional(),
        force: z.boolean().optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async ({ docId, title, contentMdx, mode = "append", force = false, tags }) => {
      const existing = await prisma.document.findUnique({ where: { id: docId } });
      if (!existing) return errorResult(`Document not found: ${docId}`);

      if (title === undefined && contentMdx === undefined && tags === undefined) {
        return errorResult("No updatable fields provided");
      }

      let nextContent: string | undefined;
      if (contentMdx !== undefined) {
        if (mode === "append") {
          nextContent =
            existing.contentMdx.trim().length > 0
              ? `${existing.contentMdx}\n\n${contentMdx}`
              : contentMdx;
        } else {
          const existingTaskIds = citedCardIds(existing.contentMdx);
          const nextTaskIds = new Set(citedCardIds(contentMdx));
          const removedTaskIds = existingTaskIds.filter((id) => !nextTaskIds.has(id));
          if (removedTaskIds.length > 0 && !force) {
            return errorResult(
              `Refusing to replace contentMdx because existing <Task> blocks would be removed: ${removedTaskIds.join(", ")}. Pass force=true to override.`
            );
          }
          nextContent = contentMdx;
        }
        const validation = validateDocContentMdx(nextContent);
        if (!validation.ok) {
          return errorResult(validation.error);
        }
      }

      let tagIds: string[] | undefined;
      if (tags !== undefined) {
        try {
          tagIds = await resolveTagIdsByNames(tags);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : "Invalid tags");
        }
      }

      const data = {
        ...(title !== undefined ? { title } : {}),
        ...(nextContent !== undefined ? { contentMdx: nextContent } : {}),
      };

      // The whole update (tag replacement included) runs in one transaction so
      // readers never observe a half-applied state (mcp-server spec R5).
      await prisma.$transaction(async (tx) => {
        if (tagIds !== undefined) {
          await tx.documentTag.deleteMany({ where: { docId: existing.id } });
          if (tagIds.length > 0) {
            await tx.documentTag.createMany({
              data: tagIds.map((tagId) => ({ docId: existing.id, tagId })),
            });
          }
        }
        if (Object.keys(data).length > 0) {
          await tx.document.update({ where: { id: existing.id }, data });
        }
      });

      const updated = await prisma.document.findUnique({
        where: { id: existing.id },
        include: docSummaryInclude,
      });
      if (!updated) return errorResult(`Document not found: ${docId}`);
      const { docTags, ...rest } = updated;
      const warnings =
        nextContent && looksEscaped(nextContent)
          ? ["contentMdx appears to contain escaped Markdown"]
          : undefined;
      return jsonResult({
        ...rest,
        tags: docTags.map((dt) => dt.tag),
        ...(warnings ? { warnings } : {}),
      });
    }
  );
}
