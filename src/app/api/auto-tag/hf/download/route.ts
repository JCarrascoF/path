import { cancelHfDownload, startHfDownload } from "@/lib/aiModels";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = body as { repo?: unknown; filename?: unknown } | null;
  const result = startHfDownload(parsed?.repo, parsed?.filename);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json(
    {
      download: result.download,
      alreadyExists: Boolean(result.alreadyExists),
      alreadyActive: Boolean(result.alreadyActive),
    },
    { status: 202 }
  );
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const filename = searchParams.get("filename");
  const result = cancelHfDownload(filename);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ cancelled: true, download: result.download });
}
