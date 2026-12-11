import {
  getAutoTagRuntimeConfig,
  updateAutoTagRuntimeConfig,
} from "@/lib/decisionModel";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getAutoTagRuntimeConfig();

  return Response.json({
    jevConfigured: Boolean(cfg.jevUrl),
    llmConfigured: Boolean(cfg.llmUrl),
    jevModel: cfg.jevModel,
    jevProtocol: cfg.jevProtocol,
    llmModel: cfg.llmModel,
    thresholdAuto: cfg.thresholdAuto,
    thresholdSuggest: cfg.thresholdSuggest,
    maxAutoTags: cfg.maxAutoTags,
    inspectorEnabled: cfg.inspectorEnabled,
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
    jevProtocol?: unknown;
    thresholdAuto?: unknown;
    thresholdSuggest?: unknown;
    maxAutoTags?: unknown;
  };

  const next = updateAutoTagRuntimeConfig({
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
    inspectorEnabled: next.inspectorEnabled,
  });
}
