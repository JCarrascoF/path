import { prisma } from "@/lib/prisma";

const TAG_CHARSET = /^[\w\s-]+$/;

export function validateTagName(name: unknown): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof name !== "string") return { ok: false, error: "name must be a string" };
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 50) return { ok: false, error: "name must be 1-50 chars" };
  if (!TAG_CHARSET.test(trimmed)) return { ok: false, error: "name has invalid characters" };
  return { ok: true, name: trimmed };
}

export async function findTagIgnoreCase(name: string) {
  const lower = name.toLowerCase();
  const all = await prisma.tag.findMany();
  return all.find((t) => t.name.toLowerCase() === lower) ?? null;
}

export { prisma };
