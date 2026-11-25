import { createHash, timingSafeEqual } from "node:crypto";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Verifies the Bearer token against `PATH_MCP_TOKEN`.
 * Returns `null` when authorized, or a `503`/`401` Response otherwise.
 */
export function verifyMcpAuth(req: Request): Response | null {
  const expected = process.env.PATH_MCP_TOKEN?.trim();
  if (!expected) {
    return Response.json(
      { error: "MCP server is disabled: PATH_MCP_TOKEN is not configured" },
      { status: 503 }
    );
  }

  const header = req.headers.get("authorization");
  if (!header) {
    return Response.json({ error: "Missing Authorization header" }, { status: 401 });
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return Response.json({ error: "Invalid Authorization scheme" }, { status: 401 });
  }

  const provided = match[1].trim();
  const isValid = timingSafeEqual(sha256(provided), sha256(expected));
  if (!isValid) {
    return Response.json({ error: "Invalid MCP token" }, { status: 401 });
  }

  return null;
}
