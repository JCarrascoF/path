import type { Prisma } from "@/generated/prisma/client";

/**
 * Criterios de una vista guardada (technical.md §6). El orden y el texto se
 * normalizan al guardar; los tags se validan contra los existentes.
 */
const ORDERS = ["manual", "dueDate", "priority"] as const;
export type SavedOrder = (typeof ORDERS)[number];

export type SavedViewCriteria = {
  tagIds: string[];
  text: string;
  order: SavedOrder;
  includeArchived: boolean;
};

export function isSavedOrder(value: unknown): value is SavedOrder {
  return typeof value === "string" && (ORDERS as readonly string[]).includes(value);
}

/**
 * Valida el cuerpo de una vista. Devuelve los criterios normalizados o un error
 * de forma (400). Un criterio ausente toma el default de "sin filtros".
 */
export function parseSavedViewBody(
  body: unknown
):
  | { ok: true; name: string; criteria: SavedViewCriteria }
  | { ok: false; error: string } {
  const raw = body as { name?: unknown; criteria?: unknown };

  if (typeof raw?.name !== "string" || raw.name.trim() === "") {
    return { ok: false, error: "name must be a non-empty string" };
  }

  const criteria = (raw.criteria ?? {}) as Record<string, unknown>;

  const tagIds = criteria.tagIds ?? [];
  if (!Array.isArray(tagIds) || tagIds.some((id) => typeof id !== "string")) {
    return { ok: false, error: "criteria.tagIds must be an array of strings" };
  }

  const text = criteria.text ?? "";
  if (typeof text !== "string") {
    return { ok: false, error: "criteria.text must be a string" };
  }

  const order = criteria.order ?? "manual";
  if (!isSavedOrder(order)) {
    return { ok: false, error: "criteria.order must be manual, dueDate or priority" };
  }

  const includeArchived = criteria.includeArchived ?? false;
  if (typeof includeArchived !== "boolean") {
    return { ok: false, error: "criteria.includeArchived must be a boolean" };
  }

  return {
    ok: true,
    name: raw.name.trim(),
    criteria: { tagIds: tagIds as string[], text: text.trim(), order, includeArchived },
  };
}

type SavedViewRow = { id: string; name: string; criteria: Prisma.JsonValue };

/**
 * Forma pública de una vista: `criteria` siempre con las cuatro claves. Vive
 * aquí y no en `route.ts` porque un route file solo puede exportar handlers.
 */
export function serializeSavedView(view: SavedViewRow) {
  const criteria = (view.criteria ?? {}) as Partial<SavedViewCriteria>;
  return {
    id: view.id,
    name: view.name,
    criteria: {
      tagIds: criteria.tagIds ?? [],
      text: criteria.text ?? "",
      order: criteria.order ?? "manual",
      includeArchived: criteria.includeArchived ?? false,
    } satisfies SavedViewCriteria,
  };
}
