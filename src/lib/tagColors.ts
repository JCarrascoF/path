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

export function isValidTagColor(value: unknown): value is TagColorKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(TAG_COLORS, value);
}

export function getTagColorDef(color?: string | null): TagColorDef | null {
  if (!isValidTagColor(color)) return null;
  return TAG_COLORS[color];
}

/**
 * Returns a CSS `background` value for the left vertical color bar of `HazeCard`:
 * solid hex for 1 colored tag, punchy vertical `linear-gradient` with clear
 * color plateaus for 2+, or `null`.
 */
export function buildHazeColorBarBackground(
  tags: { color?: string | null }[]
): string | null {
  const hexes = tags
    .map((t) => getTagColorDef(t.color)?.hex ?? null)
    .filter((h): h is string => h !== null);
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
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

/**
 * Returns the bottom-most tag color hex so the expanding hover footer
 * continues the card's left stripe seamlessly without restarting the gradient.
 */
export function getHazeColorBarTailHex(
  tags: { color?: string | null }[]
): string | null {
  const hexes = tags
    .map((t) => getTagColorDef(t.color)?.hex ?? null)
    .filter((h): h is string => h !== null);
  return hexes.length > 0 ? hexes[hexes.length - 1] : null;
}
