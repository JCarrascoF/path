import { NextResponse } from "next/server";
import {
  ImportValidationError,
  importMergeData,
  validateImportPayload,
} from "@/lib/data-portability";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    const payload = validateImportPayload(raw);
    const summary = await importMergeData(prisma, payload);
    return NextResponse.json({ ok: true, summary }, { status: 200 });
  } catch (err) {
    if (err instanceof ImportValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Failed to import data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
