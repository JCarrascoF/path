import { prisma } from "@/lib/prisma";
import { ensureAutoTagConfigLoaded, suggestTagColorWithLlm } from "@/lib/decisionModel";
import { recordPathAiRun } from "@/lib/hazeAutoTag";
import { isColorTooClose, pickAutoTagColor } from "@/lib/tagColors";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await ensureAutoTagConfigLoaded();
  const { id } = await params;

  let excludeColors: string[] = [];
  try {
    const body = (await req.json()) as { excludeColors?: unknown };
    if (Array.isArray(body?.excludeColors)) {
      excludeColors = body.excludeColors.filter(
        (c): c is string => typeof c === "string" && c.trim().length > 0
      );
    }
  } catch {
    // Empty or non-JSON body is valid
  }

  const tag = await prisma.tag.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!tag) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const allTags = await prisma.tag.findMany({ select: { color: true } });
  const existingColors = [
    ...allTags.map((t) => t.color),
    ...excludeColors,
  ];

  const startedAt = Date.now();
  let trace: {
    model: string;
    durationMs?: number;
    request?: unknown;
    rawContent?: string;
    color?: string | null;
    error?: string;
  } = { model: "(unset)" };
  const llmColor = await suggestTagColorWithLlm(tag.name, existingColors, (t) => {
    trace = t;
  });

  const llmTooClose = Boolean(llmColor && isColorTooClose(llmColor, existingColors));
  const color =
    llmColor && !llmTooClose
      ? llmColor
      : pickAutoTagColor(existingColors, `${tag.name}:${excludeColors.length}`);
  const source = llmColor && !llmTooClose ? "llm" : "fallback";

  if (trace.model !== "(unset)" || trace.error || trace.rawContent) {
    recordPathAiRun({
      id: `${startedAt}-color-${tag.id}`,
      kind: "suggest-color",
      hazeId: `tag:${tag.id}`,
      excerpt: `Color: ${tag.name}`,
      startedAt: new Date(startedAt).toISOString(),
      durationMs: Date.now() - startedAt,
      status: trace.error ? "error" : "completed",
      reason:
        llmColor && !llmTooClose
          ? `LLM → ${llmColor}`
          : llmTooClose
            ? `LLM ${llmColor} too close → distinct ${color}`
            : `Fallback → ${color}`,
      llm: {
        model: trace.model,
        ...(trace.durationMs !== undefined ? { durationMs: trace.durationMs } : {}),
        ...(trace.request !== undefined ? { request: trace.request } : {}),
        generatedTags: llmColor ? [llmColor] : [],
        appliedTags: [color],
        ...(trace.rawContent ? { rawOutput: trace.rawContent } : {}),
        ...(trace.error ? { error: trace.error } : {}),
      },
    });
  }

  return Response.json({
    color,
    source,
  });
}
