"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { FOCUS_RING } from "@/components/ui/Button";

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
      className={`${className ?? ""} rounded-md transition-colors data-[over=true]:bg-surface-hover/70 data-[over=true]:ring-2 data-[over=true]:ring-inset data-[over=true]:ring-blue-500/40`}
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
  priority,
  isBatchDragging,
  children,
  className,
  style,
  onOpen,
}: {
  cardId: string;
  priority?: string | null;
  isBatchDragging?: boolean;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onOpen?: (e: React.MouseEvent) => void;
}) {
  const drag = useDraggable({ id: `${CARD_DRAG}${cardId}` });
  const drop = useDroppable({ id: `${CARD_DROP}${cardId}` });

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      style={style}
      {...drag.attributes}
      {...drag.listeners}
      role="button"
      tabIndex={0}
      onClick={(e) => onOpen?.(e)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen?.(e as unknown as React.MouseEvent);
        }
      }}
      data-dragging={drag.isDragging || isBatchDragging ? "true" : undefined}
      data-priority={priority || undefined}
      className={`${className ?? ""} ${drag.isDragging || isBatchDragging ? "opacity-40" : ""} ${FOCUS_RING} touch-manipulation`}
    >
      {children}
    </div>
  );
}
