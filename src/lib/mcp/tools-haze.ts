import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validateTagName } from "@/app/api/tags/lib";
import { errorResult, jsonResult } from "./responses";
import { resolveTagIdsByNames } from "./tags";

const hazeInclude = {
  hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

function serializeHaze(haze: {
  id: string;
  contentMdx: string;
  createdAt: Date;
  updatedAt: Date;
  hazeTags: { source: "manual" | "auto"; tag: { id: string; name: string; color: string | null } }[];
}) {
  const { hazeTags, ...rest } = haze;
  return { ...rest, tags: hazeTags.map((ht) => ({ ...ht.tag, source: ht.source })) };
}

export function registerHazeTools(server: McpServer) {
  server.registerTool(
    "list_hazes",
    {
      description: "List recent Haze captures (read-only) for triage into Ground or Summit.",
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional(),
      },
    },
    async ({ limit = 50 }) => {
      const hazes = await prisma.haze.findMany({
        orderBy: { createdAt: "desc" },
        take: limit,
        include: hazeInclude,
      });
      return jsonResult({ hazes: hazes.map(serializeHaze) });
    }
  );

  server.registerTool(
    "get_haze",
    {
      description: "Get a single Haze capture by id (read-only).",
      inputSchema: {
        hazeId: z.string().min(1),
      },
    },
    async ({ hazeId }) => {
      const haze = await prisma.haze.findUnique({
        where: { id: hazeId },
        include: hazeInclude,
      });
      if (!haze) return errorResult(`Haze not found: ${hazeId}`);
      return jsonResult(serializeHaze(haze));
    }
  );

  server.registerTool(
    "set_haze_tags",
    {
      description:
        'Replace the full tag set of a Haze capture (empty list clears all tags). Names resolve case-insensitively against the tag catalog; missing tags are created. New links are recorded with source "manual"; links to tags already on the haze keep their original source.',
      inputSchema: {
        hazeId: z.string().min(1),
        tags: z.array(z.string()),
      },
    },
    async ({ hazeId, tags }) => {
      const existing = await prisma.haze.findUnique({
        where: { id: hazeId },
        select: { id: true },
      });
      if (!existing) return errorResult(`Haze not found: ${hazeId}`);

      // Validate every name before creating anything so error paths leave the
      // DB untouched (mcp-server spec R10).
      for (const rawName of tags) {
        const validated = validateTagName(rawName);
        if (!validated.ok) {
          return errorResult(`Invalid tag "${rawName}": ${validated.error}`);
        }
      }

      let tagIds: string[];
      try {
        tagIds = await resolveTagIdsByNames(tags);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : "Invalid tags");
      }

      const updated = await prisma.$transaction(async (tx) => {
        const prevTags = await tx.hazeTag.findMany({
          where: { hazeId },
          select: { tagId: true, source: true },
        });
        const prevSourceById = new Map(prevTags.map((pt) => [pt.tagId, pt.source]));

        await tx.hazeTag.deleteMany({ where: { hazeId } });
        if (tagIds.length > 0) {
          await tx.hazeTag.createMany({
            data: tagIds.map((tagId) => ({
              hazeId,
              tagId,
              source: prevSourceById.get(tagId) ?? ("manual" as const),
            })),
          });
        }
        return tx.haze.findUnique({ where: { id: hazeId }, include: hazeInclude });
      });

      if (!updated) return errorResult(`Haze not found: ${hazeId}`);
      return jsonResult(serializeHaze(updated));
    }
  );
}
