import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { errorResult, jsonResult } from "./responses";

const hazeInclude = {
  hazeTags: { include: { tag: { select: { id: true, name: true, color: true } } } },
} as const;

function serializeHaze(haze: {
  id: string;
  contentMdx: string;
  createdAt: Date;
  updatedAt: Date;
  hazeTags: { tag: { id: string; name: string; color: string | null } }[];
}) {
  const { hazeTags, ...rest } = haze;
  return { ...rest, tags: hazeTags.map((ht) => ht.tag) };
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
}
