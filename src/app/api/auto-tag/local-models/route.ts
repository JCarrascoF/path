import { deleteLocalModel, listLocalModels } from "@/lib/aiModels";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(listLocalModels());
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list local models.";
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const filename = searchParams.get("filename");
  const result = deleteLocalModel(filename);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ deleted: result.deleted });
}
