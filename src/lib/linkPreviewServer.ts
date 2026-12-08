import dns from "node:dns/promises";
import net from "node:net";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { ExternalLinkPreview, InternalLinkPreview } from "@/lib/linkPreview";
import {
  extractFirstExternalUrl,
  formatCleanUrl,
  type LinkPreview,
} from "@/lib/hazeLinkPreview";

const FETCH_TIMEOUT_MS = 4500;
const MAX_HTML_BYTES = 262_144; // 256 KB
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_MAX_ENTRIES = 500;

type CacheEntry = {
  value: ExternalLinkPreview;
  expiresAt: number;
};

const externalCache = new Map<string, CacheEntry>();

function getCachedExternal(url: string): ExternalLinkPreview | null {
  const entry = externalCache.get(url);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    externalCache.delete(url);
    return null;
  }
  // Refresh LRU position
  externalCache.delete(url);
  externalCache.set(url, entry);
  return entry.value;
}

function setCachedExternal(url: string, value: ExternalLinkPreview) {
  if (externalCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = externalCache.keys().next().value;
    if (oldest !== undefined) externalCache.delete(oldest);
  }
  externalCache.set(url, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

/**
 * Returns `true` when an IPv4 or IPv6 address belongs to a private, loopback,
 * link-local, or reserved range that must not be reached by server-side fetch.
 */
function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local
    if (a === 172 && b >= 16 && b <= 31) return true; // private
    if (a === 192 && b === 168) return true; // private
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(normalized.slice(7));
    }
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA
    if (normalized.startsWith("fe80")) return true; // link-local
    if (normalized.startsWith("ff")) return true; // multicast
    return false;
  }
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  if (net.isIP(lower)) {
    return isPrivateOrReservedIp(lower);
  }
  return false;
}

async function assertSafeRemoteUrl(parsed: URL): Promise<void> {
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Unsupported protocol");
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("Blocked local or private host");
  }
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (records.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Blocked private IP resolution");
    }
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string | undefined {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const propMatch = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    if (!propMatch) continue;
    const key = propMatch[1].toLowerCase();
    if (!keys.includes(key)) continue;
    const contentMatch = tag.match(/content\s*=\s*["']([^"']*)["']/i);
    if (contentMatch && contentMatch[1].trim()) {
      return decodeHtmlEntities(contentMatch[1]);
    }
  }
  return undefined;
}

function extractTitle(html: string): string | undefined {
  const ogTitle = extractMetaContent(html, ["og:title", "twitter:title"]);
  if (ogTitle) return ogTitle;
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (match && match[1].trim()) {
    return decodeHtmlEntities(match[1]);
  }
  return undefined;
}

function resolveMaybeRelativeUrl(raw: string | undefined, baseUrl: string): string | undefined {
  if (!raw) return undefined;
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      return resolved.toString();
    }
  } catch {
    /* noop */
  }
  return undefined;
}

function extractFavicon(html: string, baseUrl: string): string {
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const relMatch = tag.match(/rel\s*=\s*["']([^"']+)["']/i);
    if (!relMatch) continue;
    const rel = relMatch[1].toLowerCase();
    if (!rel.includes("icon")) continue;
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    const resolved = resolveMaybeRelativeUrl(hrefMatch?.[1], baseUrl);
    if (resolved) return resolved;
  }
  return new URL("/favicon.ico", baseUrl).toString();
}

export function parseInternalPathTarget(
  rawUrl: string,
  requestOrigin?: string
): { subApp: "ground"; id: string; relativeUrl: string } | { subApp: "summit"; id: string; relativeUrl: string } | null {
  try {
    let pathname: string;
    let searchParams: URLSearchParams;
    if (rawUrl.startsWith("/")) {
      const parsed = new URL(rawUrl, "http://path.local");
      pathname = parsed.pathname;
      searchParams = parsed.searchParams;
    } else {
      const parsed = new URL(rawUrl);
      if (!requestOrigin || parsed.origin !== requestOrigin) return null;
      pathname = parsed.pathname;
      searchParams = parsed.searchParams;
    }

    if (pathname === "/ground") {
      const docId = searchParams.get("doc");
      if (docId) {
        return { subApp: "ground", id: docId, relativeUrl: `/ground?doc=${encodeURIComponent(docId)}` };
      }
    }

    const summitMatch = pathname.match(/^\/summit\/card\/([^/]+)$/);
    if (summitMatch) {
      const cardId = decodeURIComponent(summitMatch[1]);
      return {
        subApp: "summit",
        id: cardId,
        relativeUrl: `/summit/card/${encodeURIComponent(cardId)}`,
      };
    }
  } catch {
    /* noop */
  }
  return null;
}

export async function resolveInternalPreview(
  target: NonNullable<ReturnType<typeof parseInternalPathTarget>>
): Promise<InternalLinkPreview | null> {
  if (target.subApp === "ground") {
    const doc = await prisma.document.findUnique({
      where: { id: target.id },
      select: {
        title: true,
        project: { select: { name: true } },
      },
    });
    if (!doc) return null;
    return {
      kind: "internal",
      subApp: "ground",
      url: target.relativeUrl,
      title: doc.title,
      context: `Ground · ${doc.project.name}`,
    };
  }

  const card = await prisma.card.findUnique({
    where: { id: target.id },
    select: {
      title: true,
      column: { select: { name: true } },
    },
  });
  if (!card) return null;
  return {
    kind: "internal",
    subApp: "summit",
    url: target.relativeUrl,
    title: card.title,
    context: `Summit · ${card.column.name}`,
  };
}

export async function resolveExternalPreview(rawUrl: string): Promise<ExternalLinkPreview> {
  const parsed = new URL(rawUrl);
  const normalizedUrl = parsed.toString();
  const cached = getCachedExternal(normalizedUrl);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    // Follow redirects manually so every hop is validated against the
    // SSRF rules before any request is issued (and before the body is read).
    let currentUrl = normalizedUrl;
    let res: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      await assertSafeRemoteUrl(new URL(currentUrl));
      res = await fetch(currentUrl, {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          "User-Agent": "PathLinkPreview/1.0 (+https://github.com)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) break;
        currentUrl = new URL(location, currentUrl).toString();
        res = null;
        continue;
      }
      break;
    }
    if (!res) {
      throw new Error("Too many redirects");
    }

    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }

    const finalUrl = new URL(currentUrl);

    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("Non-HTML content type");
    }

    const reader = res.body?.getReader();
    let html = "";
    if (reader) {
      const decoder = new TextDecoder();
      let total = 0;
      while (total < MAX_HTML_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (html.includes("</head>")) break;
      }
      await reader.cancel().catch(() => {});
    }

    const title = extractTitle(html);
    if (!title) {
      throw new Error("No title found");
    }

    const description = extractMetaContent(html, [
      "og:description",
      "twitter:description",
      "description",
    ]);
    const image = resolveMaybeRelativeUrl(
      extractMetaContent(html, ["og:image", "twitter:image"]),
      finalUrl.toString()
    );
    const favicon = extractFavicon(html, finalUrl.toString());

    const preview: ExternalLinkPreview = {
      kind: "external",
      url: normalizedUrl,
      domain: finalUrl.hostname.replace(/^www\./, ""),
      title,
      ...(description ? { description } : {}),
      ...(image ? { image } : {}),
      favicon,
    };

    setCachedExternal(normalizedUrl, preview);
    return preview;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Triggers a non-blocking, best-effort refresh of `Haze.linkPreview` when the
 * first external URL in `contentMdx` changes.
 */
export function scheduleHazeLinkPreviewRefresh(
  hazeId: string,
  contentMdx: string,
  existingPreview?: unknown
): void {
  const firstUrl = extractFirstExternalUrl(contentMdx);
  const prevUrl =
    existingPreview &&
    typeof existingPreview === "object" &&
    "url" in existingPreview
      ? (existingPreview as { url?: unknown }).url
      : undefined;

  if (!firstUrl) {
    if (existingPreview != null) {
      void prisma.haze
        .update({ where: { id: hazeId }, data: { linkPreview: Prisma.DbNull } })
        .catch(() => {});
    }
    return;
  }

  if (prevUrl === firstUrl) return;

  void (async () => {
    const { domain } = formatCleanUrl(firstUrl);
    let preview: LinkPreview = { url: firstUrl, domain };
    try {
      const og = await resolveExternalPreview(firstUrl);
      preview = {
        url: firstUrl,
        domain: og.domain || domain,
        ...(og.title ? { title: og.title.slice(0, 200) } : {}),
        ...(og.description ? { description: og.description.slice(0, 300) } : {}),
        ...(og.image ? { imageUrl: og.image } : {}),
      };
    } catch {
      // Fallback to { url, domain } when upstream blocks or times out.
    }
    try {
      await prisma.haze.update({
        where: { id: hazeId },
        data: { linkPreview: preview as Prisma.InputJsonValue },
      });
    } catch {
      // Never fail background refresh.
    }
  })();
}
