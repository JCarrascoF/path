import {
  ensureAutoTagConfigLoaded,
  getAutoTagRuntimeConfig,
  isJevActive,
  isLlmActive,
  resetAutoTagConfigInDb,
  saveAutoTagConfigToDb,
  validateAutoTagConfigPatch,
  type AutoTagRuntimeConfig,
} from "@/lib/decisionModel";

export const dynamic = "force-dynamic";

function serializeConfig(cfg: AutoTagRuntimeConfig) {
  return {
    jevConfigured: isJevActive(cfg),
    llmConfigured: isLlmActive(cfg),
    jevEnabled: cfg.jevEnabled,
    jevUrl: cfg.jevUrl,
    jevModel: cfg.jevModel,
    hasJevApiKey: Boolean(cfg.jevApiKey),
    jevProtocol: cfg.jevProtocol,
    llmEnabled: cfg.llmEnabled,
    llmUrl: cfg.llmUrl,
    llmModel: cfg.llmModel,
    hasLlmApiKey: Boolean(cfg.llmApiKey),
    thresholdAuto: cfg.thresholdAuto,
    thresholdSuggest: cfg.thresholdSuggest,
    maxAutoTags: cfg.maxAutoTags,
    timeoutMs: cfg.timeoutMs,
    inspectorEnabled: cfg.inspectorEnabled,
    hasDbOverrides: cfg.hasDbOverrides,
  };
}

export async function GET() {
  await ensureAutoTagConfigLoaded();
  const cfg = getAutoTagRuntimeConfig();
  return Response.json(serializeConfig(cfg));
}

export async function PATCH(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validated = validateAutoTagConfigPatch(body);
  if (!validated.ok) {
    return Response.json({ error: validated.error }, { status: 400 });
  }

  const next = await saveAutoTagConfigToDb(validated.patch);
  return Response.json(serializeConfig(next));
}

export async function DELETE() {
  const next = await resetAutoTagConfigInDb();
  return Response.json(serializeConfig(next));
}
