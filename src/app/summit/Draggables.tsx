"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { FOCUS_RING } from "@/components/ui/Button";
import {
  DND_CONTAINER_SOURCE_CLASS,
  DND_SOURCE_CLASS,
} from "@/lib/dnd";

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

/** Contenedor droppable de una columna completa (cabecera + cuerpo).
 * El nodo droppable exterior permanece fijo en su slot flex para que las
 * colisiones de `dnd-kit` no oscilen mientras la columna interior se desplaza.
 */
export function ColumnDropZone({
  columnId,
  label,
  isDragging,
  isReordering,
  style,
  children,
  wrapperClassName,
  className,
}: {
  columnId: string;
  label: string;
  isDragging?: boolean;
  isReordering?: boolean;
  style?: React.CSSProperties;
  children: React.ReactNode;
  wrapperClassName?: string;
  className?: string;
}) {
  const { setNodeRef } = useDroppable({ id: `${COL_DROP}${columnId}` });
  return (
    <div ref={setNodeRef} className={wrapperClassName}>
      <section
        style={style}
        className={`${className ?? ""} ${isDragging ? DND_CONTAINER_SOURCE_CLASS : ""} ${
          isReordering
            ? "transition-[transform,opacity] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] motion-reduce:transition-none"
            : ""
        }`}
        aria-label={label}
        data-column-id={columnId}
        data-dragging={isDragging ? "true" : undefined}
      >
        {children}
      </section>
    </div>
  );
}

/** Zona de drop del cuerpo: soltar aquí añade la card al final. */
export function ColumnBodyDropZone({
  columnId,
  isOverOverride,
  animatePadding,
  style,
  children,
  className,
}: {
  columnId: string;
  isOverOverride?: boolean;
  animatePadding?: boolean;
  style?: React.CSSProperties;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COL_BODY_DROP}${columnId}` });
  const activeOver = isOverOverride ?? isOver;
  return (
    <div
      ref={setNodeRef}
      style={style}
      data-col-body={columnId}
      data-over={activeOver ? "true" : undefined}
      className={`${className ?? ""} relative rounded-md ${
        animatePadding
          ? "transition-[background-color,border-color,box-shadow,padding-bottom] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] motion-reduce:transition-none"
          : "transition-colors"
      } data-[over=true]:bg-surface-hover/70 data-[over=true]:ring-2 data-[over=true]:ring-inset data-[over=true]:ring-interactive-ring`}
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
        isDragging ? DND_SOURCE_CLASS : ""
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
      data-card-id={cardId}
      data-dragging={drag.isDragging || isBatchDragging ? "true" : undefined}
      data-priority={priority || undefined}
      className={`${className ?? ""} ${drag.isDragging || isBatchDragging ? DND_SOURCE_CLASS : ""} ${FOCUS_RING} touch-manipulation`}
    >
      {children}
    </div>
  );
}
