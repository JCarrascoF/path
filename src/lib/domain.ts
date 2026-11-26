import { prisma } from "@/lib/prisma";

/**
 * Shared dueDate parsing for the MCP tools and the card REST endpoint.
 * `provided: false` = argument not sent (no change); `null` = clear; ISO
 * date string = set; non-ISO string = invalid.
 */
export type ParsedDueDate =
  | { provided: false; value: undefined }
  | { provided: true; invalid: false; value: Date | null }
  | { provided: true; invalid: true };

export function parseOptionalDueDate(dueDate: string | null | undefined): ParsedDueDate {
  if (dueDate === undefined) return { provided: false, value: undefined };
  if (dueDate === null) return { provided: true, invalid: false, value: null };
  const parsed = Date.parse(dueDate);
  if (Number.isNaN(parsed)) {
    return { provided: true, invalid: true };
  }
  return { provided: true, invalid: false, value: new Date(parsed) };
}

/**
 * Shared card-comment creation: card existence check + trim semantics
 * (an empty body is rejected, matching `POST /api/cards/[id]/comments`).
 */
export async function appendCardComment(cardId: string, body: string) {
  const card = await prisma.card.findUnique({ where: { id: cardId }, select: { id: true } });
  if (!card) {
    throw new Error(`Card not found: ${cardId}`);
  }
  const trimmed = body.trim();
  if (trimmed.length === 0) {
    throw new Error("body must not be empty");
  }
  return prisma.comment.create({
    data: { cardId: card.id, body: trimmed },
    select: { id: true, body: true, createdAt: true },
  });
}
