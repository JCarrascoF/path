import { NextRequest, NextResponse } from "next/server";
import {
  parseInternalPathTarget,
  resolveExternalPreview,
  resolveInternalPreview,
} from "@/lib/linkPreviewServer";

export const dynamic = "force-dynamic";

function resolveRequestOrigin(req: NextRequest): string {
  const rawHost =
    req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const host = rawHost?.split(",")[0]?.trim();
  if (!host) return req.nextUrl.origin;

  const rawProto = req.headers.get("x-forwarded-proto");
  const proto =
    rawProto?.split(",")[0]?.trim() ||
    req.nextUrl.protocol.replace(/:$/, "") ||
    "http";
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url")?.trim();
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  const internalTarget = parseInternalPathTarget(rawUrl, resolveRequestOrigin(req));
  if (internalTarget) {
    try {
      const preview = await resolveInternalPreview(internalTarget);
      if (!preview) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json(preview, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch {
      return NextResponse.json({ error: "Failed to resolve internal link" }, { status: 500 });
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }

  try {
    const preview = await resolveExternalPreview(parsed.toString());
    return NextResponse.json(preview, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch link preview";
    const isBlocked =
      message.includes("Blocked") || message.includes("Unsupported protocol");
    return NextResponse.json({ error: message }, { status: isBlocked ? 400 : 502 });
  }
}
