/**
 * Ids de card citados con `<Task cardId="…">` en el contenido MDX.
 * Se usa para marcar la lista derivada (doc-tasks.md R3) y para detectar
 * nodos quitados al guardar (R12).
 */
export function citedCardIds(contentMdx: string): string[] {
  return [...contentMdx.matchAll(/<Task[^>]*cardId="([^"]+)"/g)].map((m) => m[1]);
}
