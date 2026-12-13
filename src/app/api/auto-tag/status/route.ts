import { ensureAutoTagConfigLoaded } from "@/lib/decisionModel";
import { clearRecentAutoTagRuns, getAutoTagStatus } from "@/lib/hazeAutoTag";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureAutoTagConfigLoaded();
  return Response.json(getAutoTagStatus());
}

export async function DELETE() {
  await ensureAutoTagConfigLoaded();
  clearRecentAutoTagRuns();
  return Response.json(getAutoTagStatus());
}
