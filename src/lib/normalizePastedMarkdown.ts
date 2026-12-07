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

const MD_HEADING_RE = /^\s{0,3}#{1,6}\s+\S/;
const MD_BLOCK_RE =
  /^\s{0,3}(?:[-*+]\s+(?:\[[ xX]\]\s*)?\S|\d{1,3}\.\s+\S|>\s+\S|(?:---+|\*\*\*+)\s*$|\|.+\|\s*$)/;
const MD_INLINE_RE = /(\*\*|__)(?=\S)[^\n]*?\S\1|\[[^\]\n]+\]\([^\s)]+\)|`[^`\n]+`/;

/**
 * Conservatively detects whether plain text looks like unescaped Markdown
 * (e.g. >= 2 block-level Markdown lines, a closed fenced code block, or a
 * heading paired with inline Markdown) so WYSIWYG paste can render it directly.
 */
export function looksLikeMarkdown(text: string): boolean {
  if (!text || text.length < 4 || looksEscaped(text)) return false;
  if (/^#!/.test(text.trimStart())) return false;

  const lines = text.split("\n");
  let activeFence: string | null = null;
  let closedFences = 0;
  let headingCount = 0;
  let blockSignals = 0;
  let inlineSignals = 0;

  for (const line of lines) {
    const fenceMatch = line.trimStart().match(/^(`{3,}|~{3,})/);
    if (activeFence) {
      if (
        fenceMatch &&
        fenceMatch[1][0] === activeFence[0] &&
        fenceMatch[1].length >= activeFence.length
      ) {
        activeFence = null;
        closedFences++;
      }
      continue;
    }
    if (fenceMatch) {
      activeFence = fenceMatch[1];
      continue;
    }

    if (MD_HEADING_RE.test(line)) {
      headingCount++;
      blockSignals++;
    } else if (MD_BLOCK_RE.test(line)) {
      blockSignals++;
    }

    if (MD_INLINE_RE.test(line)) {
      inlineSignals++;
    }
  }

  if (closedFences >= 1) return true;
  if (blockSignals >= 2) return true;
  if (headingCount >= 1 && inlineSignals >= 1) return true;
  return false;
}

/**
 * Detects a GFM table header row: a line that starts and ends with `|`.
 */
function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length > 1;
}

/**
 * Collapses blank lines between consecutive GFM table rows so the table is
 * syntactically valid after unescaping. Only merges runs of lines that are
 * table rows (or the separator row) with blank lines between them.
 */
function compactTableBlocks(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let i = 0;
  let activeFence: string | null = null;

  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = line.trimStart().match(/^(`{3,}|~{3,})/);

    if (activeFence) {
      out.push(line);
      if (
        fenceMatch &&
        fenceMatch[1][0] === activeFence[0] &&
        fenceMatch[1].length >= activeFence.length
      ) {
        activeFence = null;
      }
      i++;
      continue;
    }

    if (fenceMatch) {
      activeFence = fenceMatch[1];
      out.push(line);
      i++;
      continue;
    }

    if (!isTableLine(line)) {
      out.push(line);
      i++;
      continue;
    }

    // Found a table row — collect the full table block, skipping blank lines
    // between rows and collapsing them.
    const block: string[] = [line];
    i++;

    while (i < lines.length) {
      // Skip blank lines that sit between table rows
      if (lines[i].trim() === "") {
        // Look ahead: is there a table row after the blanks?
        let j = i;
        while (j < lines.length && lines[j].trim() === "") j++;
        if (j < lines.length && isTableLine(lines[j])) {
          // Skip the blanks and continue collecting
          i = j;
          block.push(lines[i]);
          i++;
          continue;
        }
        // No table row after blanks — emit the blanks and stop the block
        while (i < lines.length && lines[i].trim() === "") {
          block.push(lines[i]);
          i++;
        }
        break;
      }

      if (isTableLine(lines[i])) {
        block.push(lines[i]);
        i++;
        continue;
      }

      // Non-table, non-blank line — end the block
      break;
    }

    out.push(...block);
  }

  return out.join("\n");
}

/**
 * Unescapes Markdown ASCII punctuation (`\X -> X`, `\\ -> \`) in a single pass,
 * preserving the interior of already-delimited code blocks (```` ``` ```` / `~~~`).
 * Also compacts GFM table rows that were separated by blank lines so the
 * resulting table is syntactically valid.
 */
export function unescapeMarkdown(text: string): string {
  if (!text) return text;
  const unescaped = mapLinesOutsideFences(
    text,
    (line) => line.replace(ESCAPED_MD_PUNCT_RE, "$1")
  );
  return compactTableBlocks(unescaped);
}
