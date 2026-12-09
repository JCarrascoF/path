import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Ensures at least one `HazeDesk` exists and returns the first desk by `order`.
 */
export async function ensureDefaultDesk(db: DbClient = prisma) {
  const first = await db.hazeDesk.findFirst({ orderBy: { order: "asc" } });
  if (first) return first;
  return db.hazeDesk.create({ data: { order: 0 } });
}

/**
 * Deletes any `HazeDesk` with 0 hazes, always keeping at least one desk in the database
 * and optionally preserving specified desk IDs (e.g. a newly created active empty desk).
 */
export async function cleanupEmptyDesks(
  db: DbClient = prisma,
  excludeDeskIds: string[] = []
): Promise<void> {
  const desks = await db.hazeDesk.findMany({
    orderBy: { order: "asc" },
    include: { _count: { select: { hazes: true } } },
  });
  if (desks.length <= 1) return;

  const exclude = new Set(excludeDeskIds);
  const toDelete: string[] = [];
  let remaining = desks.length;

  for (const desk of desks) {
    if (remaining <= 1) break;
    if (desk._count.hazes === 0 && !exclude.has(desk.id)) {
      toDelete.push(desk.id);
      remaining--;
    }
  }

  if (toDelete.length > 0) {
    await db.hazeDesk.deleteMany({ where: { id: { in: toDelete } } });
  }
}

/**
 * Picks the desk with the highest affinity for the given `tagIds`
 * (most hazes sharing any of those tags, tie-broken by desk `order` asc).
 * Falls back to the first desk by `order`.
 */
export async function pickDeskByTagAffinity(
  tagIds: string[],
  db: DbClient = prisma
) {
  const defaultDesk = await ensureDefaultDesk(db);
  if (tagIds.length === 0) return defaultDesk;

  const desks = await db.hazeDesk.findMany({
    orderBy: { order: "asc" },
    include: {
      hazes: {
        where: { hazeTags: { some: { tagId: { in: tagIds } } } },
        select: { id: true },
      },
    },
  });

  let bestDesk = defaultDesk;
  let bestCount = 0;
  for (const desk of desks) {
    if (desk.hazes.length > bestCount) {
      bestCount = desk.hazes.length;
      bestDesk = desk;
    }
  }
  return bestDesk;
}

/**
 * Normalizes a raw `name` value: trims, caps at 40 chars, returns null for empty/non-string.
 */
export function normalizeDeskName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : null;
}
