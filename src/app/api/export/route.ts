import { NextResponse } from "next/server";
import pkg from "../../../../package.json";
import { exportAllData } from "@/lib/data-portability";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await exportAllData(prisma, pkg.version);
  const datePart = payload.exportedAt.slice(0, 10);

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Content-Disposition": `attachment; filename="path-export-${datePart}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
