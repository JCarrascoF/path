import {
  ensureAutoTagConfigLoaded,
  getAutoTagRuntimeConfig,
  getEnvLockedAutoTagFields,
  isJevActive,
  isLlmActive,
  resetAutoTagConfigInDb,
  saveAutoTagConfigToDb,
  validateAutoTagConfigPatch,
  type AutoTagConfigPatch,
  type AutoTagRuntimeConfig,
} from "@/lib/decisionModel";
import { restartAutoTagReviewScheduler } from "@/lib/hazeAutoTag";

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
    reviewIntervalMin: cfg.reviewIntervalMin,
    inspectorEnabled: cfg.inspectorEnabled,
    debugLogsEnabled: cfg.debugLogsEnabled,
    hfBaseUrl: cfg.hfBaseUrl,
    hasHfToken: Boolean(cfg.hfToken),
    maxAttachmentMb: cfg.maxAttachmentMb,
    envLocked: getEnvLockedAutoTagFields(),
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

  const locked = getEnvLockedAutoTagFields();
  const effectivePatch: AutoTagConfigPatch = { ...validated.patch };
  if (locked.debugLogsEnabled) delete effectivePatch.debugLogsEnabled;
  if (locked.reviewIntervalMin) delete effectivePatch.reviewIntervalMin;
  if (locked.hfBaseUrl) delete effectivePatch.hfBaseUrl;
  if (locked.hfToken) delete effectivePatch.hfToken;
  if (locked.maxAttachmentMb) delete effectivePatch.maxAttachmentMb;

  const next = await saveAutoTagConfigToDb(effectivePatch);
  if (effectivePatch.reviewIntervalMin !== undefined) {
    restartAutoTagReviewScheduler();
  }
  return Response.json(serializeConfig(next));
}

export async function DELETE() {
  const next = await resetAutoTagConfigInDb();
  restartAutoTagReviewScheduler();
  return Response.json(serializeConfig(next));
}
