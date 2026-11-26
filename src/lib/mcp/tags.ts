import { findTagIgnoreCase, prisma, validateTagName } from "@/app/api/tags/lib";

/**
 * Resolves tag names case-insensitively, creating any missing tags.
 * Throws an Error with a clear message if any tag name fails validation.
 */
export async function resolveTagIdsByNames(tagNames: string[]): Promise<string[]> {
  const ids: string[] = [];
  const seen = new Set<string>();

  for (const rawName of tagNames) {
    const validated = validateTagName(rawName);
    if (!validated.ok) {
      throw new Error(`Invalid tag "${rawName}": ${validated.error}`);
    }

    const existing = await findTagIgnoreCase(validated.name);
    const tag = existing ?? (await prisma.tag.create({ data: { name: validated.name } }));
    if (!seen.has(tag.id)) {
      seen.add(tag.id);
      ids.push(tag.id);
    }
  }

  return ids;
}
