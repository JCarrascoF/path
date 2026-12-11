import { clearRecentAutoTagRuns, getAutoTagStatus } from "@/lib/hazeAutoTag";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(getAutoTagStatus());
}

export async function DELETE() {
  clearRecentAutoTagRuns();
  return Response.json(getAutoTagStatus());
}
