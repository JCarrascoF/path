import { prisma } from "@/lib/prisma";
import {
  ensureAutoTagConfigLoaded,
  getAutoTagRuntimeConfig,
  isJevActive,
  isLlmActive,
} from "@/lib/decisionModel";
import { scheduleHazeAutoTag } from "@/lib/hazeAutoTag";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const haze = await prisma.haze.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!haze) {
    return Response.json({ error: "Haze not found" }, { status: 404 });
  }

  await ensureAutoTagConfigLoaded();
  const cfg = getAutoTagRuntimeConfig();
  if (!isJevActive(cfg) && !isLlmActive(cfg)) {
    return Response.json({ queued: false, configured: false });
  }

  scheduleHazeAutoTag(id);
  return Response.json({ queued: true, configured: true }, { status: 202 });
}
