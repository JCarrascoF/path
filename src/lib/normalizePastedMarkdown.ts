/**
 * Detection and normalization of over-escaped Markdown/GFM text (e.g. `\#`, `\*\*`, `\-`, `\|`).
 *
 * Used at paste time and on document load to offer the user an explicit preview & cleanup
 * without silently rewriting user-authored text or saving-time content.
 */

/**
 * CommonMark ASCII punctuation characters that can be backslash-escaped in Markdown.
 * Restricting unescaping to this set avoids mangling `\n`, `\t`, regexes (`\d`, `\s`),
 * or Windows paths (`C:\Users\...`).
 */
const ESCAPED_MD_PUNCT_RE = /\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g;

/**
 * Strong Markdown-specific escape patterns (line-start headings, lists, blockquotes,
 * thematic breaks, tables, bold/italic, links, fenced code).
 */
const STRONG_MD_ESCAPE_RE =
  /(^|\n)\s*\\(?:#{1,6}|[-*+]|>|---|\d+\.)|\\(\*{1,2}|_{1,2}|`|\[|\]|\|)/gm;

function mapLinesOutsideFences(
  text: string,
  onOutsideLine: (line: string) => string | null
): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let activeFence: string | null = null;

  for (const line of lines) {
    const fenceMatch = line.trimStart().match(/^(`{3,}|~{3,})/);

    if (activeFence) {
      if (onOutsideLine !== DROP_INSIDE) {
        out.push(line);
      }
      if (
        fenceMatch &&
        fenceMatch[1][0] === activeFence[0] &&
        fenceMatch[1].length >= activeFence.length
      ) {
        activeFence = null;
      }
      continue;
    }

    if (fenceMatch) {
      activeFence = fenceMatch[1];
      if (onOutsideLine !== DROP_INSIDE) {
        out.push(line);
      }
      continue;
    }

    const mapped = onOutsideLine(line);
    if (mapped !== null) {
      out.push(mapped);
    }
  }

  return out.join("\n");
}

const DROP_INSIDE = (line: string) => line;

/**
 * Conservatively detects whether `text` looks like escaped Markdown.
 * Returns `false` for short/ordinary text with 1–2 incidental backslashes.
 */
export function looksEscaped(text: string): boolean {
  if (!text || text.length < 4) return false;

  const withoutCode = mapLinesOutsideFences(text, DROP_INSIDE);
  if (!withoutCode) return false;

  const allMatches = withoutCode.match(ESCAPED_MD_PUNCT_RE);
  if (!allMatches || allMatches.length < 3) return false;

  const strongMatches = withoutCode.match(STRONG_MD_ESCAPE_RE);
  if (strongMatches && strongMatches.length >= 2) return true;

  // Fallback density check for heavily escaped text (>= 3 escapes per 100 chars, min 4).
  const densityPer100 = (allMatches.length / withoutCode.length) * 100;
  return allMatches.length >= 4 && densityPer100 >= 3;
}

/**
 * Unescapes Markdown ASCII punctuation (`\X -> X`, `\\ -> \`) in a single pass,
 * preserving the interior of already-delimited code blocks (```` ``` ```` / `~~~`).
 */
export function unescapeMarkdown(text: string): string {
  if (!text) return text;
  return mapLinesOutsideFences(text, (line) => line.replace(ESCAPED_MD_PUNCT_RE, "$1"));
}
