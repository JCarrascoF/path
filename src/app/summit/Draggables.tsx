"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";

/**
 * Piezas arrastrables del tablero (board.md R4, R10–R12).
 * Prefijos de id: `col:`/`dcol:` columnas, `card:`/`dcard:` cards, `colbody:` zona
 * de drop del cuerpo de una columna.
 */
export const COL_DRAG = "col:";
export const COL_DROP = "dcol:";
export const CARD_DRAG = "card:";
export const CARD_DROP = "dcard:";
export const COL_BODY_DROP = "colbody:";

/** Contenedor droppable de una columna completa (cabecera + cuerpo). */
export function ColumnDropZone({
  columnId,
  label,
  children,
  className,
}: {
  columnId: string;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef } = useDroppable({ id: `${COL_DROP}${columnId}` });
  return (
    <section ref={setNodeRef} className={className} aria-label={label} data-column-id={columnId}>
      {children}
    </section>
  );
}

/** Zona de drop del cuerpo: soltar aquí añade la card al final. */
export function ColumnBodyDropZone({
  columnId,
  children,
  className,
}: {
  columnId: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COL_BODY_DROP}${columnId}` });
  return (
    <div
      ref={setNodeRef}
      data-over={isOver ? "true" : undefined}
      className={className}
    >
      {children}
    </div>
  );
}

/** Asa de arrastre de la cabecera de columna (R4). */
export function ColumnDragHandle({ columnId, children }: { columnId: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${COL_DRAG}${columnId}`,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-dragging={isDragging ? "true" : undefined}
      className={`flex items-center gap-2 min-w-0 flex-1 cursor-grab touch-manipulation ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      {children}
    </div>
  );
}

/** Card arrastrable y también destino de drop de otras cards (R10). */
export function DraggableCard({
  cardId,
  children,
  className,
  onOpen,
}: {
  cardId: string;
  children: React.ReactNode;
  className?: string;
  onOpen?: () => void;
}) {
  const drag = useDraggable({ id: `${CARD_DRAG}${cardId}` });
  const drop = useDroppable({ id: `${CARD_DROP}${cardId}` });

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.attributes}
      {...drag.listeners}
      onClick={onOpen}
      data-dragging={drag.isDragging ? "true" : undefined}
      className={`${className ?? ""} ${drag.isDragging ? "opacity-40" : ""} touch-manipulation`}
    >
      {children}
    </div>
  );
}
