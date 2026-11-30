import pkg from "../../../../package.json";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json(
      { ok: true, db: "connected", version: pkg.version },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return Response.json(
      { ok: false, db: "error", error: String(e) },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
