import { prisma } from "@/lib/prisma";
import { mergeTagsInTx, TagMergeError } from "../lib";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { sourceTagId, targetTagId } = (body ?? {}) as {
    sourceTagId?: unknown;
    targetTagId?: unknown;
  };

  if (
    typeof sourceTagId !== "string" ||
    typeof targetTagId !== "string" ||
    !sourceTagId ||
    !targetTagId
  ) {
    return Response.json(
      { error: "sourceTagId and targetTagId are required" },
      { status: 400 }
    );
  }

  try {
    const target = await prisma.$transaction((tx) =>
      mergeTagsInTx(tx, sourceTagId, targetTagId)
    );
    return Response.json(target);
  } catch (err) {
    if (err instanceof TagMergeError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
