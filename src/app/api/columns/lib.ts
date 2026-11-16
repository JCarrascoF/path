const COLUMN_NAME_MAX = 50;

/** Nombre de columna: recortado, 1-50 caracteres (board.md R2). */
export function validateColumnName(
  name: unknown
): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof name !== "string") return { ok: false, error: "name must be a string" };
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > COLUMN_NAME_MAX) {
    return { ok: false, error: `name must be 1-${COLUMN_NAME_MAX} chars` };
  }
  return { ok: true, name: trimmed };
}
