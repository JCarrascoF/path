import { probeSidecarModels, validateSidecarUrl } from "@/lib/decisionModel";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawUrl = (body as { url?: unknown } | null)?.url;
  const validated = validateSidecarUrl(rawUrl);
  if (!validated.ok || !validated.value) {
    return Response.json(
      { ok: false, models: [], error: validated.ok ? "URL is required" : validated.error },
      { status: 400 }
    );
  }

  const result = await probeSidecarModels(validated.value);
  return Response.json(result);
}
