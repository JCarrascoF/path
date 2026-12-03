const MAX_TITLE_LENGTH = 100;

function stripMarkdownLine(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/, "")
    .replace(/^[-*+]\s+/, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function truncateTitle(clean: string): string {
  return clean.length > MAX_TITLE_LENGTH
    ? `${clean.slice(0, MAX_TITLE_LENGTH).trimEnd()}…`
    : clean;
}

function firstMeaningfulLine(
  contentMdx: string
): { index: number; raw: string; clean: string } | null {
  const lines = contentMdx.split(/\r?\n/);
  const index = lines.findIndex((l) => l.trim().length > 0);
  if (index === -1) return null;

  const raw = lines[index];
  const clean = stripMarkdownLine(raw);
  if (!clean) return null;

  return { index, raw, clean };
}

/**
 * Derive a document title from a Haze's Markdown content: the first non-empty
 * line, stripped of markdown syntax and truncated to 100 chars (with an
 * ellipsis). Returns null when there is no usable line.
 */
export function deriveTitleFromHaze(contentMdx: string): string | null {
  const line = firstMeaningfulLine(contentMdx);
  if (!line) return null;
  return truncateTitle(line.clean);
}

/**
 * Derive a Ground document title and body from a Haze's Markdown content.
 * Uses the first non-empty line as title; if it fits without truncation (and
 * is not an inline image/JSX tag), removes it from the body to avoid
 * duplication. When truncated, keeps the full line in the body.
 */
export function deriveDocFromHaze(contentMdx: string): {
  title: string;
  contentMdx: string;
} {
  const line = firstMeaningfulLine(contentMdx);
  if (!line) {
    return { title: "Untitled", contentMdx };
  }

  const title = truncateTitle(line.clean);
  const isSpecialBlock = /!\[[^\]]*\]\([^)]+\)|^<[A-Z]/.test(line.raw.trim());
  const truncated = line.clean.length > MAX_TITLE_LENGTH;

  if (isSpecialBlock || truncated) {
    return { title, contentMdx };
  }

  const remaining = contentMdx.split(/\r?\n/).slice(line.index + 1);
  while (remaining.length > 0 && remaining[0].trim() === "") {
    remaining.shift();
  }

  return {
    title,
    contentMdx: remaining.join("\n"),
  };
}
