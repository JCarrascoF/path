import {
  getAutoTagRuntimeConfig,
  listAvailableModels,
  updateAutoTagRuntimeConfig,
} from "@/lib/decisionModel";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getAutoTagRuntimeConfig();
  const [jevModels, llmModels] = await Promise.all([
    cfg.jevUrl ? listAvailableModels(cfg.jevUrl) : Promise.resolve([]),
    cfg.llmUrl ? listAvailableModels(cfg.llmUrl) : Promise.resolve([]),
  ]);

  return Response.json({
    jevConfigured: Boolean(cfg.jevUrl),
    llmConfigured: Boolean(cfg.llmUrl),
    jevModel: cfg.jevModel,
    jevProtocol: cfg.jevProtocol,
    llmModel: cfg.llmModel,
    thresholdAuto: cfg.thresholdAuto,
    thresholdSuggest: cfg.thresholdSuggest,
    maxAutoTags: cfg.maxAutoTags,
    availableJevModels: jevModels,
    availableLlmModels: llmModels,
  });
}

export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const b = body as {
    jevModel?: unknown;
    llmModel?: unknown;
    jevProtocol?: unknown;
    thresholdAuto?: unknown;
    thresholdSuggest?: unknown;
    maxAutoTags?: unknown;
  };

  const next = updateAutoTagRuntimeConfig({
    ...(typeof b.jevModel === "string" ? { jevModel: b.jevModel } : {}),
    ...(typeof b.llmModel === "string" ? { llmModel: b.llmModel } : {}),
    ...(b.jevProtocol === "systemone" || b.jevProtocol === "chat"
      ? { jevProtocol: b.jevProtocol }
      : {}),
    ...(typeof b.thresholdAuto === "number" ? { thresholdAuto: b.thresholdAuto } : {}),
    ...(typeof b.thresholdSuggest === "number" ? { thresholdSuggest: b.thresholdSuggest } : {}),
    ...(typeof b.maxAutoTags === "number" ? { maxAutoTags: b.maxAutoTags } : {}),
  });

  return Response.json({
    jevConfigured: Boolean(next.jevUrl),
    llmConfigured: Boolean(next.llmUrl),
    jevModel: next.jevModel,
    jevProtocol: next.jevProtocol,
    llmModel: next.llmModel,
    thresholdAuto: next.thresholdAuto,
    thresholdSuggest: next.thresholdSuggest,
    maxAutoTags: next.maxAutoTags,
  });
}
