/**
 * Desplazamiento Y de previsualización de una card durante el arrastre de otra
 * (board.md R10): las cards hacen hueco en la posición de destino.
 *
 * `sourceIndex` es el índice de la card arrastrada en esta columna o `-1` si
 * viene de otra columna; `sameColumnAsTarget` indica si el destino del
 * arrastre es esta misma columna.
 */
export function dragPreviewShift(args: {
  cardIndex: number;
  isMovedCard: boolean;
  sourceIndex: number;
  sameColumnAsTarget: boolean;
  targetPosition: number;
  step: number;
}): number {
  const { cardIndex, isMovedCard, sourceIndex, sameColumnAsTarget, targetPosition, step } = args;
  if (isMovedCard) return 0;
  if (sameColumnAsTarget) {
    if (sourceIndex !== -1) {
      if (sourceIndex > targetPosition && cardIndex >= targetPosition && cardIndex < sourceIndex) {
        return step;
      }
      if (sourceIndex < targetPosition && cardIndex > sourceIndex && cardIndex <= targetPosition) {
        return -step;
      }
      return 0;
    }
    return cardIndex >= targetPosition ? step : 0;
  }
  return sourceIndex !== -1 && cardIndex > sourceIndex ? -step : 0;
}
