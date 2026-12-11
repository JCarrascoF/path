export const TAG_COLOR_KEYS = [
  "slate",
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
  "cyan",
  "orange",
] as const;

export type TagColorKey = (typeof TAG_COLOR_KEYS)[number];

function toHexFromAny(color: string | null | undefined): string | null {
  if (!color) return null;
  if (color in TAG_COLORS) return TAG_COLORS[color as TagColorKey].hex;
  if (isHexTagColor(color)) return normalizeTagColor(color);
  return null;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Perceptual color distance (Redmean weighted Euclidean, ~0..765).
 * Values < 110 look noticeably similar to the human eye.
 */
export function colorDistance(colorA: string, colorB: string): number {
  const hexA = toHexFromAny(colorA);
  const hexB = toHexFromAny(colorB);
  if (!hexA || !hexB) return Infinity;
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  const rMean = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
  );
}

/**
 * Returns true if `candidate` is perceptually too close to any color in `existingColors`.
 */
export function isColorTooClose(
  candidate: string,
  existingColors: (string | null | undefined)[],
  minDistance = 110
): boolean {
  for (const existing of existingColors) {
    if (!existing) continue;
    if (colorDistance(candidate, existing) < minDistance) return true;
  }
  return false;
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = light - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/**
 * Picks a vivid `#RRGGBB` color that maximizes perceptual distance from all
 * existing catalog colors, using a deterministic hash of `tagName` to break ties.
 */
export function pickAutoTagColor(
  existingColors: (string | null | undefined)[],
  tagName: string
): string {
  const existingHexes = existingColors
    .map((c) => toHexFromAny(c))
    .filter((c): c is string => Boolean(c));

  let hash = 0;
  const lower = tagName.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  }

  // Generate 72 well-spaced vivid candidates across hues and lightnesses
  const candidates: string[] = [];
  const goldenAngle = 137.508;
  const startHue = hash % 360;
  const satBands = [72, 85, 62];
  const lightBands = [48, 56, 40];
  for (let i = 0; i < 72; i++) {
    const hue = (startHue + i * goldenAngle) % 360;
    const sat = satBands[i % satBands.length];
    const light = lightBands[Math.floor(i / 24) % lightBands.length];
    candidates.push(hslToHex(hue, sat, light));
  }

  if (existingHexes.length === 0) {
    return candidates[0];
  }

  let bestColor = candidates[0];
  let bestMinDist = -1;
  for (const cand of candidates) {
    let minDist = Infinity;
    for (const ex of existingHexes) {
      const d = colorDistance(cand, ex);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      bestColor = cand;
    }
  }
  return bestColor;
}

export type TagColorDef = {
  key: TagColorKey;
  hex: string;
  dotClass: string;
  pillClass: string;
  pillStyle: { backgroundColor: string; borderColor: string };
};

function makeColor(
  key: TagColorKey,
  hex: string,
  dotClass: string,
  pillClass: string
): TagColorDef {
  return {
    key,
    hex,
    dotClass,
    pillClass,
    pillStyle: {
      backgroundColor: `${hex}38`,
      borderColor: `${hex}88`,
    },
  };
}

export const TAG_COLORS: Record<TagColorKey, TagColorDef> = {
  slate: makeColor("slate", "#64748b", "bg-slate-500", "text-slate-800 dark:text-slate-200"),
  blue: makeColor("blue", "#3b82f6", "bg-blue-500", "text-blue-800 dark:text-blue-200"),
  emerald: makeColor("emerald", "#10b981", "bg-emerald-500", "text-emerald-800 dark:text-emerald-200"),
  amber: makeColor("amber", "#f59e0b", "bg-amber-500", "text-amber-900 dark:text-amber-200"),
  rose: makeColor("rose", "#f43f5e", "bg-rose-500", "text-rose-800 dark:text-rose-200"),
  violet: makeColor("violet", "#8b5cf6", "bg-violet-500", "text-violet-800 dark:text-violet-200"),
  cyan: makeColor("cyan", "#06b6d4", "bg-cyan-500", "text-cyan-800 dark:text-cyan-200"),
  orange: makeColor("orange", "#f97316", "bg-orange-500", "text-orange-800 dark:text-orange-200"),
};

export const TAG_LUMINANCE_STORAGE_KEY = "path.tagLuminanceCap";
export const TAG_LUMINANCE_DEFAULT = 70;
export const TAG_LUMINANCE_MIN = 20;
export const TAG_LUMINANCE_MAX = 100;

function clampLuminanceCap(n: number): number {
  return Math.min(TAG_LUMINANCE_MAX, Math.max(TAG_LUMINANCE_MIN, Math.round(n)));
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

/**
 * Caps a hex color's WCAG relative luminance to `(capPercent / 100) * 0.50`
 * in linear RGB so hue is preserved while overly bright colors tone down first.
 */
export function applyTagLuminanceCap(hex: string, capPercent: number): string {
  if (capPercent >= TAG_LUMINANCE_MAX) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);
  const y = 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
  const maxY = (clampLuminanceCap(capPercent) / 100) * 0.5;
  if (y <= maxY || y <= 0) return hex;
  const scale = maxY / y;
  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${toHex(linearToSrgb(rl * scale))}${toHex(linearToSrgb(gl * scale))}${toHex(linearToSrgb(bl * scale))}`;
}

export function isHexTagColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim());
}

export function normalizeTagColor(value: string): string {
  const trimmed = value.trim();
  return isHexTagColor(trimmed) ? trimmed.toLowerCase() : trimmed;
}

export function isValidTagColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (Object.prototype.hasOwnProperty.call(TAG_COLORS, value) || isHexTagColor(value))
  );
}

export function getTagColorDef(
  color?: string | null,
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): TagColorDef | null {
  if (!isValidTagColor(color)) return null;
  if (Object.prototype.hasOwnProperty.call(TAG_COLORS, color)) {
    const def = TAG_COLORS[color as TagColorKey];
    if (luminanceCap >= TAG_LUMINANCE_MAX) return def;
    const hex = applyTagLuminanceCap(def.hex, luminanceCap);
    return {
      ...def,
      hex,
      pillStyle: {
        backgroundColor: `${hex}38`,
        borderColor: `${hex}88`,
      },
    };
  }
  const normalized = normalizeTagColor(color);
  const hex =
    luminanceCap >= TAG_LUMINANCE_MAX
      ? normalized
      : applyTagLuminanceCap(normalized, luminanceCap);
  return {
    key: normalized as TagColorKey,
    hex,
    dotClass: "",
    pillClass: "text-ink-primary",
    pillStyle: {
      backgroundColor: `${hex}38`,
      borderColor: `${hex}88`,
    },
  };
}

function getTagHexes(
  tags: { color?: string | null }[],
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): string[] {
  return tags
    .map((t) => getTagColorDef(t.color, luminanceCap)?.hex ?? null)
    .filter((h): h is string => h !== null);
}

function buildLinearColorGradient(
  hexes: string[],
  direction: "to bottom" | "to right" | "to left" | "135deg"
): string | null {
  if (hexes.length === 0) return null;
  if (hexes.length === 1) return hexes[0];

  const n = hexes.length;
  const blend = Math.min(15, Math.round(30 / n));
  const stops: string[] = [];
  hexes.forEach((hex, i) => {
    const segStart = Math.round((i / n) * 100);
    const segEnd = Math.round(((i + 1) / n) * 100);
    const plateauStart = i === 0 ? 0 : segStart + blend;
    const plateauEnd = i === n - 1 ? 100 : segEnd - blend;
    stops.push(`${hex} ${plateauStart}%`, `${hex} ${plateauEnd}%`);
  });
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}

/**
 * Returns a CSS `background` value for the left vertical color bar of `HazeCard`:
 * solid hex for 1 colored tag, punchy vertical `linear-gradient` with clear
 * color plateaus for 2+, or `null`.
 */
export function buildHazeColorBarBackground(
  tags: { color?: string | null }[],
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): string | null {
  return buildLinearColorGradient(getTagHexes(tags, luminanceCap), "to bottom");
}

/**
 * Returns a CSS `background` value for the concentric L-shaped color bar of `HazeCard`:
 * solid hex for 1 colored tag, or a mirrored L-gradient for 2+ (vertical `to bottom`
 * on the left 4px edge and horizontal `to left` on the bottom 4px edge so both edges
 * meet at the bottom-left corner with the same color and mirror each other), or `null`.
 */
export function buildHazeLBarBackground(
  tags: { color?: string | null }[],
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): string | null {
  const hexes = getTagHexes(tags, luminanceCap);
  if (hexes.length === 0) return null;
  if (hexes.length === 1) return hexes[0];
  const left = buildLinearColorGradient(hexes, "to bottom");
  const bottom = buildLinearColorGradient(hexes, "to left");
  return `${left} left top / 4px 100% no-repeat border-box, ${bottom} left bottom / 100% 4px no-repeat border-box`;
}

/**
 * Returns a CSS `background` value for the expanding hover footer's L-bar:
 * continues the tail hex down the left 4px edge and mirrors the gradient
 * (`to left`) across the bottom 4px edge.
 */
export function buildHazeFooterBarBackground(
  tags: { color?: string | null }[],
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): string | null {
  const hexes = getTagHexes(tags, luminanceCap);
  if (hexes.length === 0) return null;
  if (hexes.length === 1) return hexes[0];
  const tailHex = hexes[hexes.length - 1];
  const bottom = buildLinearColorGradient(hexes, "to left");
  return `linear-gradient(${tailHex}, ${tailHex}) left top / 4px 100% no-repeat border-box, ${bottom} left bottom / 100% 4px no-repeat border-box`;
}

/**
 * Returns the bottom-most tag color hex so the expanding hover footer
 * continues the card's left stripe seamlessly without restarting the gradient.
 */
export function getHazeColorBarTailHex(
  tags: { color?: string | null }[],
  luminanceCap: number = TAG_LUMINANCE_DEFAULT
): string | null {
  const hexes = getTagHexes(tags, luminanceCap);
  return hexes.length > 0 ? hexes[hexes.length - 1] : null;
}
