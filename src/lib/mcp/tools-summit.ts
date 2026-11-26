import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { columnReindexOperations, serializeCard } from "@/app/api/cards/lib";
import { prisma } from "@/lib/prisma";
import { appendCardComment, parseOptionalDueDate } from "@/lib/domain";
import { errorResult, jsonResult } from "./responses";
import { nextCardSortOrder } from "./sort";
import { resolveTagIdsByNames } from "./tags";

const cardInclude = {
  cardTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

const prioritySchema = z.enum(["low", "medium", "high"]);

export function registerSummitTools(server: McpServer) {
  server.registerTool(
    "get_board",
    {
      description: "Get the Summit board: ordered columns and all active (non-archived) cards.",
      inputSchema: {},
    },
    async () => {
      const [columns, cards] = await Promise.all([
        prisma.column.findMany({
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, sortOrder: true, isDone: true },
        }),
        prisma.card.findMany({
          where: { archivedAt: null },
          orderBy: [{ columnId: "asc" }, { sortOrder: "asc" }],
          include: cardInclude,
        }),
      ]);
      return jsonResult({ columns, cards: cards.map(serializeCard) });
    }
  );

  server.registerTool(
    "list_cards",
    {
      description: "List Summit cards with optional filters (columnId, priority, tag, search, includeArchived).",
      inputSchema: {
        columnId: z.string().min(1).optional(),
        priority: prioritySchema.optional(),
        tag: z.string().min(1).optional(),
        search: z.string().optional(),
        includeArchived: z.boolean().optional(),
      },
    },
    async ({ columnId, priority, tag, search, includeArchived = false }) => {
      const trimmedSearch = search?.trim();
      const cards = await prisma.card.findMany({
        where: {
          ...(includeArchived ? {} : { archivedAt: null }),
          ...(columnId ? { columnId } : {}),
          ...(priority ? { priority } : {}),
          ...(tag ? { cardTags: { some: { tag: { name: { equals: tag.trim(), mode: "insensitive" } } } } } : {}),
          ...(trimmedSearch
            ? {
                OR: [
                  { title: { contains: trimmedSearch, mode: "insensitive" } },
                  { descriptionMdx: { contains: trimmedSearch, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: [{ columnId: "asc" }, { sortOrder: "asc" }],
        include: cardInclude,
      });
      return jsonResult({ cards: cards.map(serializeCard) });
    }
  );

  server.registerTool(
    "get_card",
    {
      description: "Get full details of a Summit card including description, tags, sourceDocument, and comments.",
      inputSchema: {
        cardId: z.string().min(1),
      },
    },
    async ({ cardId }) => {
      const card = await prisma.card.findUnique({
        where: { id: cardId },
        include: {
          ...cardInclude,
          column: { select: { id: true, name: true, isDone: true } },
          sourceDocument: { select: { id: true, title: true, projectId: true } },
          comments: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!card) return errorResult(`Card not found: ${cardId}`);
      return jsonResult(serializeCard(card));
    }
  );

  server.registerTool(
    "create_card",
    {
      description: "Create a new Summit card.",
      inputSchema: {
        title: z.string().trim().min(1),
        columnId: z.string().min(1).optional(),
        descriptionMdx: z.string().optional(),
        priority: prioritySchema.nullable().optional(),
        dueDate: z.string().nullable().optional(),
        sourceDocumentId: z.string().min(1).nullable().optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async ({ title, columnId, descriptionMdx, priority, dueDate, sourceDocumentId, tags }) => {
      const targetColumn = columnId
        ? await prisma.column.findUnique({ where: { id: columnId } })
        : await prisma.column.findFirst({ orderBy: { sortOrder: "asc" } });

      if (!targetColumn) {
        return errorResult(columnId ? `Column not found: ${columnId}` : "No columns exist in Summit");
      }

      if (sourceDocumentId) {
        const doc = await prisma.document.findUnique({ where: { id: sourceDocumentId } });
        if (!doc) return errorResult(`Source document not found: ${sourceDocumentId}`);
      }

      const parsed = parseOptionalDueDate(dueDate);
      if (parsed.provided && parsed.invalid) {
        return errorResult(`Invalid dueDate "${dueDate}": must be an ISO date string`);
      }

      let tagIds: string[] = [];
      if (tags && tags.length > 0) {
        try {
          tagIds = await resolveTagIdsByNames(tags);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : "Invalid tags");
        }
      }

      const created = await prisma.card.create({
        data: {
          title,
          columnId: targetColumn.id,
          descriptionMdx: descriptionMdx ?? "",
          priority: priority ?? null,
          dueDate: parsed.value ?? null,
          sourceDocumentId: sourceDocumentId ?? null,
          sortOrder: await nextCardSortOrder(targetColumn.id),
          completedAt: targetColumn.isDone ? new Date() : null,
          cardTags: tagIds.length > 0 ? { create: tagIds.map((tagId) => ({ tagId })) } : undefined,
        },
        include: cardInclude,
      });

      const reindexOps = await columnReindexOperations(targetColumn.id);
      if (reindexOps.length > 0) {
        await prisma.$transaction(reindexOps);
      }

      const fresh = await prisma.card.findUnique({
        where: { id: created.id },
        include: cardInclude,
      });
      return jsonResult(serializeCard(fresh ?? created));
    }
  );

  server.registerTool(
    "update_card",
    {
      description:
        "Update a Summit card (title, descriptionMdx, priority, dueDate, columnId, tags). Moving to/from an isDone column updates completedAt.",
      inputSchema: {
        cardId: z.string().min(1),
        title: z.string().trim().min(1).optional(),
        descriptionMdx: z.string().optional(),
        priority: prioritySchema.nullable().optional(),
        dueDate: z.string().nullable().optional(),
        columnId: z.string().min(1).optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async ({ cardId, title, descriptionMdx, priority, dueDate, columnId, tags }) => {
      const existing = await prisma.card.findUnique({ where: { id: cardId } });
      if (!existing) return errorResult(`Card not found: ${cardId}`);

      const parsed = parseOptionalDueDate(dueDate);
      if (parsed.provided && parsed.invalid) {
        return errorResult(`Invalid dueDate "${dueDate}": must be an ISO date string`);
      }

      let targetColumn: { id: string; isDone: boolean } | null = null;
      const columnChanged = columnId !== undefined && columnId !== existing.columnId;
      if (columnChanged) {
        targetColumn = await prisma.column.findUnique({
          where: { id: columnId },
          select: { id: true, isDone: true },
        });
        if (!targetColumn) return errorResult(`Column not found: ${columnId}`);
      }

      let tagIds: string[] | undefined;
      if (tags !== undefined) {
        try {
          tagIds = await resolveTagIdsByNames(tags);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : "Invalid tags");
        }
      }

      const data: {
        title?: string;
        descriptionMdx?: string;
        priority?: "low" | "medium" | "high" | null;
        dueDate?: Date | null;
        columnId?: string;
        completedAt?: Date | null;
      } = {
        ...(title !== undefined ? { title } : {}),
        ...(descriptionMdx !== undefined ? { descriptionMdx } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(parsed.provided ? { dueDate: parsed.value } : {}),
        ...(targetColumn
          ? {
              columnId: targetColumn.id,
              completedAt: targetColumn.isDone ? existing.completedAt ?? new Date() : null,
            }
          : {}),
      };

      if (Object.keys(data).length === 0 && tagIds === undefined) {
        return errorResult("No updatable fields provided");
      }

      // The whole update (tag replacement included) runs in one transaction so
      // readers never observe a half-applied state (mcp-server spec R8).
      await prisma.$transaction(async (tx) => {
        if (tagIds !== undefined) {
          await tx.cardTag.deleteMany({ where: { cardId: existing.id } });
          if (tagIds.length > 0) {
            await tx.cardTag.createMany({
              data: tagIds.map((tagId) => ({ cardId: existing.id, tagId })),
            });
          }
        }
        if (Object.keys(data).length > 0) {
          await tx.card.update({ where: { id: existing.id }, data });
        }
      });

      if (targetColumn) {
        const [sourceOps, targetOps] = await Promise.all([
          columnReindexOperations(existing.columnId),
          columnReindexOperations(targetColumn.id),
        ]);
        const allOps = [...sourceOps, ...targetOps];
        if (allOps.length > 0) {
          await prisma.$transaction(allOps);
        }
      }

      const updated = await prisma.card.findUnique({
        where: { id: existing.id },
        include: cardInclude,
      });
      if (!updated) return errorResult(`Card not found: ${cardId}`);
      return jsonResult(serializeCard(updated));
    }
  );

  server.registerTool(
    "add_card_comment",
    {
      description: "Add a comment to a Summit card.",
      inputSchema: {
        cardId: z.string().min(1),
        body: z.string().trim().min(1),
      },
    },
    async ({ cardId, body }) => {
      try {
        const comment = await appendCardComment(cardId, body);
        return jsonResult(comment);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Failed to add comment");
      }
    }
  );
}
