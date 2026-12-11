import { prisma } from "@/lib/prisma";
import { mergeTagsInTx, TagMergeError } from "../lib";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { sourceTagId, sourceTagIds, targetTagId } = (body ?? {}) as {
    sourceTagId?: unknown;
    sourceTagIds?: unknown;
    targetTagId?: unknown;
  };

  const sources: unknown[] = Array.isArray(sourceTagIds)
    ? sourceTagIds
    : typeof sourceTagId === "string"
      ? [sourceTagId]
      : [];

  if (
    typeof targetTagId !== "string" ||
    !targetTagId ||
    sources.length === 0 ||
    sources.some((s) => typeof s !== "string" || !s)
  ) {
    return Response.json(
      { error: "sourceTagId(s) and targetTagId are required" },
      { status: 400 }
    );
  }

  try {
    const target = await prisma.$transaction(async (tx) => {
      let result: unknown = null;
      for (const sourceId of sources as string[]) {
        result = await mergeTagsInTx(tx, sourceId, targetTagId as string);
      }
      return result;
    });
    return Response.json(target);
  } catch (err) {
    if (err instanceof TagMergeError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
