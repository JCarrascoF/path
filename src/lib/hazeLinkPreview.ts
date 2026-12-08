export type LinkPreview = {
  url: string;
  domain: string;
  title?: string;
  description?: string;
  imageUrl?: string;
};

const TRACKING_PARAMS = new Set([
  "igsh",
  "igshid",
  "stkn",
  "fbclid",
  "gclid",
  "dclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "s",
]);

/**
 * Unescapes common Markdown/MDX backslash escapes (e.g. `\=`, `\_`, `\&`).
 */
export function unescapeMarkdown(text: string): string {
  return text.replace(/\\([\\`*_{}[\]()#+\-.!~=|&?])/g, "$1");
}

/**
 * Extracts the first external http(s) URL from MDX content, ignoring Markdown
 * backslash escapes and trailing punctuation.
 */
export function extractFirstExternalUrl(contentMdx: string): string | null {
  const unescaped = unescapeMarkdown(contentMdx);
  const match = unescaped.match(/https?:\/\/[^\s<>"')\]]+/i);
  if (!match) return null;
  let candidate = match[0].replace(/[.,;:!?]+$/, "");
  while (candidate.endsWith(")") && !candidate.includes("(")) {
    candidate = candidate.slice(0, -1);
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Formats an external URL for compact UI display: strips `www.`, tracking query
 * params (`igsh`, `stkn`, `utm_*`, etc.), and trailing slashes.
 */
export function formatCleanUrl(rawUrl: string): {
  domain: string;
  displayPath: string;
  displayText: string;
} {
  try {
    const parsed = new URL(unescapeMarkdown(rawUrl));
    const domain = parsed.hostname.replace(/^www\./i, "");
    const keptParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) return;
      keptParams.append(key, value);
    });
    const path = parsed.pathname.replace(/\/+$/, "");
    const qs = keptParams.toString();
    const displayPath = `${path}${qs ? `?${qs}` : ""}`;
    return {
      domain,
      displayPath,
      displayText: displayPath ? `${domain}${displayPath}` : domain,
    };
  } catch {
    const cleaned = unescapeMarkdown(rawUrl);
    return { domain: "", displayPath: "", displayText: cleaned };
  }
}

/**
 * Returns true if the given string is a single standalone http(s) URL.
 */
export function isStandaloneUrl(line: string): boolean {
  const trimmed = unescapeMarkdown(line).trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return false;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}
