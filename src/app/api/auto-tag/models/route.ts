import {
  ensureAutoTagConfigLoaded,
  getAutoTagRuntimeConfig,
  probeSidecarModels,
  validateSidecarUrl,
} from "@/lib/decisionModel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = body as { url?: unknown; target?: unknown; apiKey?: unknown } | null;
  const validated = validateSidecarUrl(parsed?.url);
  if (!validated.ok || !validated.value) {
    return Response.json(
      { ok: false, models: [], error: validated.ok ? "URL is required" : validated.error },
      { status: 400 }
    );
  }

  let apiKey = typeof parsed?.apiKey === "string" ? parsed.apiKey.trim() : "";
  if (!apiKey && (parsed?.target === "jev" || parsed?.target === "llm")) {
    await ensureAutoTagConfigLoaded();
    const cfg = getAutoTagRuntimeConfig();
    apiKey = parsed.target === "jev" ? cfg.jevApiKey : cfg.llmApiKey;
  }

  const result = await probeSidecarModels(validated.value, apiKey);
  return Response.json(result);
}
