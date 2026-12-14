import { inspectHfRepo } from "@/lib/aiModels";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const repo = (body as { repo?: unknown } | null)?.repo;
  const result = await inspectHfRepo(repo);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({
    repo: result.repo,
    ...(result.selector ? { selector: result.selector } : {}),
    files: result.files,
    warning: result.warning,
  });
}
