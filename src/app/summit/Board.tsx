"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import AppSwitcher from "@/components/AppSwitcher";
import ConfirmDialog from "@/components/ConfirmDialog";
import FilterBar from "./FilterBar";
import { api, type SummitBoard, type SummitCard, type SummitColumn } from "@/lib/api";
import type { SetBoardParams } from "./SummitBoardRoute";

import CardIndicators from "./CardIndicators";
import ColumnMenu from "./ColumnMenu";
import {
  CARD_DRAG,
  CARD_DROP,
  COL_BODY_DROP,
  COL_DRAG,
  COL_DROP,
  ColumnBodyDropZone,
  ColumnDragHandle,
  ColumnDropZone,
  DraggableCard,
} from "./Draggables";

/** Los tres órdenes de filtering.md R12 (U5 los conecta al selector). */
const SUMMIT_ORDERS = ["manual", "dueDate", "priority"] as const;

function isSummitOrder(value: string | null): value is (typeof SUMMIT_ORDERS)[number] {
  return value !== null && (SUMMIT_ORDERS as readonly string[]).includes(value);
}

/**
 * Filtros ad-hoc sobre el tablero ya cargado (filtering.md R1–R3, R5): texto sin
 * distinguir mayúsculas sobre título y descripción, y tags combinados con Y.
 * Ocultar una card no altera datos; solo deja de renderizarse.
 */
function matchesFilters(
  card: SummitCard,
  needle: string,
  tagIds: string[]
): boolean {
  if (needle) {
    const haystack = `${card.title}\n${card.descriptionMdx ?? ""}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return tagIds.every((tagId) => card.tags.some((tag) => tag.id === tagId));
}

/**
 * Summit — tablero kanban único (docs/summit/spec/board.md).
 * El estado de filtros y orden vive en la URL (filtering.md R4); este componente
 * lo recibe ya resuelto por la página y escribe los cambios con `router.replace`.
 */
export default function Board({
  text,
  tags,
  order,
  archived,
  setParams,
}: {
  text: string | null;
  tags: string | null;
  order: string | null;
  archived: string | null;
  setParams: SetBoardParams;
}) {
  const [board, setBoard] = useState<SummitBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState<SummitColumn | null>(null);
  const [pendingArchivedDelete, setPendingArchivedDelete] = useState<SummitCard | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const addInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const showArchived = archived === "1";
  const sortOrder = isSummitOrder(order) ? order : "manual";

  const load = useCallback(async () => {
    try {
      setBoard(await api.getBoard({ includeArchived: showArchived, order: sortOrder }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el tablero");
    }
  }, [showArchived, sortOrder]);

  useEffect(() => {
    void load();
  }, [load]);

  // El panel de detalle guarda por API: al cambiar algo, el tablero se refresca
  // para que título e indicadores no queden desactualizados (card-detail.md R11).
  useEffect(() => {
    const onBoardChanged = () => void load();
    window.addEventListener("summit:board-changed", onBoardChanged);
    return () => window.removeEventListener("summit:board-changed", onBoardChanged);
  }, [load]);

  useEffect(() => {
    if (adding) addInputRef.current?.focus();
  }, [adding]);

  const run = async (action: () => Promise<unknown>) => {
    setIsPending(true);
    try {
      await action();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operación fallida");
    } finally {
      setIsPending(false);
    }
  };

  const toggleSelection = (cardId: string) => {
    setSelection((current) =>
      current.includes(cardId)
        ? current.filter((id) => id !== cardId)
        : [...current, cardId]
    );
  };

  const archiveSelected = async () => {
    const ids = selection;
    setSelection([]);
    await run(() => api.archiveCards(ids));
  };

  const submitColumn = async () => {
    const name = newName.trim();
    setAdding(false);
    setNewName("");
    if (!name) return;
    await run(() => api.createColumn(name));
  };

  const requestDelete = (column: SummitColumn) => {
    setDeleting(column);
    setMoveTo("");
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const target = deleting.cards.length > 0 ? moveTo : undefined;
    if (deleting.cards.length > 0 && !target) return;
    await run(() => api.deleteColumn(deleting.id, target));
    setDeleting(null);
    setMoveTo("");
  };

  const columns = board?.columns ?? [];
  const archivedCards = board?.archived ?? [];

  const filterText = text ?? "";
  const needle = filterText.trim().toLowerCase();
  const filterTagIds = (tags ?? "").split(",").filter(Boolean);
  const filtersActive = needle !== "" || filterTagIds.length > 0;

  // R5: filtrar no toca los datos. La selección se vacía al filtrar para que una
  // card oculta no participe en acciones en bloque (board.md R16).
  const visibleColumns = filtersActive
    ? columns.map((column) => ({
        ...column,
        cards: column.cards.filter((card) => matchesFilters(card, needle, filterTagIds)),
        total: column.cards.length,
      }))
    : columns.map((column) => ({ ...column, total: column.cards.length }));
  const visibleCount = visibleColumns.reduce((sum, c) => sum + c.cards.length, 0);
  const totalCount = columns.reduce((sum, c) => sum + c.cards.length, 0);

  // Un filtro activo no puede dejar cards ocultas en la selección (R5).
  useEffect(() => {
    setSelection([]);
  }, [needle, tags]);

  /**
   * Archivadas de una columna, para mostrarlas atenuadas junto a las activas
   * (filtering.md R7). El servidor las devuelve planas, ordenadas por
   * `archivedAt desc`.
   */
  const archivedCardsForColumn = (columnId: string): SummitCard[] =>
    archivedCards
      .filter((card) => card.columnId === columnId)
      .filter((card) => matchesFilters(card, needle, filterTagIds));
  const destinationOptions = deleting
    ? columns.filter((c) => c.id !== deleting.id)
    : [];

  // Mouse: umbral corto. Táctil: pulsación larga para no secuestrar el scroll
  // horizontal del canvas (board.md R4, technical.md §4).
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  );

  // Un arrastre de card solo puede caer en una card o en el cuerpo de una
  // columna; un arrastre de columna, solo en otra columna.
  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      const activeId = String(args.active.id);
      const allowed = activeId.startsWith(COL_DRAG)
        ? [COL_DROP]
        : [CARD_DROP, COL_BODY_DROP];
      const matches = args.droppableContainers.filter((container) =>
        allowed.some((prefix) => String(container.id).startsWith(prefix))
      );
      return closestCenter({ ...args, droppableContainers: matches });
    },
    []
  );

  /** Índice final de una columna arrastrada, excluyéndola de la lista. */
  const columnTargetIndex = (movedId: string, overId: string) => {
    const others = columns.filter((c) => c.id !== movedId).map((c) => c.id);
    const index = others.indexOf(overId);
    return index === -1 ? null : index;
  };

  /** Posición final de una card arrastrada (índice entre las demás cards). */
  const cardDropTarget = (
    movedCardId: string,
    overId: string
  ): { columnId: string; position: number } | null => {
    if (overId.startsWith(CARD_DROP)) {
      const overCardId = overId.slice(CARD_DROP.length);
      const column = columns.find((c) => c.cards.some((card) => card.id === overCardId));
      if (!column) return null;
      const others = column.cards.filter((card) => card.id !== movedCardId);
      const index = others.findIndex((card) => card.id === overCardId);
      return index === -1 ? null : { columnId: column.id, position: index };
    }
    if (overId.startsWith(COL_BODY_DROP)) {
      const columnId = overId.slice(COL_BODY_DROP.length);
      const column = columns.find((c) => c.id === columnId);
      if (!column) return null;
      // Suelta en el cuerpo: al final de la columna (R10).
      return {
        columnId,
        position: column.cards.filter((card) => card.id !== movedCardId).length,
      };
    }
    return null;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    if (activeId.startsWith(COL_DRAG)) {
      const movedId = activeId.slice(COL_DRAG.length);
      const overColumnId = overId.slice(COL_DROP.length);
      if (overColumnId === movedId) return;
      const position = columnTargetIndex(movedId, overColumnId);
      if (position === null) return;
      void run(() => api.moveColumn(movedId, position));
      return;
    }

    if (activeId.startsWith(CARD_DRAG)) {
      // Solo se mueve la card arrastrada, nunca una selección (R11).
      const movedCardId = activeId.slice(CARD_DRAG.length);
      const target = cardDropTarget(movedCardId, overId);
      if (!target) return;
      // R14: con un orden distinto de `Manual` el arrastre solo cambia de
      // columna; el orden manual guardado no se toca.
      const source = columns.find((c) => c.cards.some((card) => card.id === movedCardId));
      if (sortOrder !== "manual" && source?.id === target.columnId) return;
      void run(() =>
        api.moveCard(movedCardId, { columnId: target.columnId, position: target.position })
      );
    }
  };

  return (
    <div className="flex flex-col h-screen">
      <header className="flex items-center justify-between px-4 py-2 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-3">
          <AppSwitcher current={{ label: "Summit", path: "/summit" }} />
          <h1 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Summit</h1>
          <button
            type="button"
            aria-pressed={showArchived}
            onClick={() => {
              setSelection([]);
              setParams({ archived: showArchived ? null : "1" });
            }}
            className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {showArchived ? "Ocultar archivadas" : "Ver archivadas"}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </header>

      {!board && !error && (
        <p className="p-4 text-sm text-gray-500 dark:text-gray-400">Cargando tablero…</p>
      )}

      {board && (
        <FilterBar
          criteria={{ text: filterText, tagIds: filterTagIds, order: sortOrder, includeArchived: showArchived }}
          onChange={(patch) => {
            if (patch.order !== undefined) setSelection([]);
            setParams({
              ...(patch.text !== undefined ? { text: patch.text } : {}),
              ...(patch.tagIds !== undefined ? { tags: patch.tagIds.join(",") } : {}),
              ...(patch.order !== undefined
                ? { order: patch.order === "manual" ? null : patch.order }
                : {}),
            });
          }}
          onApplyView={(criteria) => {
            setSelection([]);
            setParams({
              text: criteria.text,
              tags: criteria.tagIds.join(","),
              order: criteria.order === "manual" ? null : criteria.order,
              archived: criteria.includeArchived ? "1" : null,
            });
          }}
        />
      )}

      {board && (
        <div
          data-testid="summit-canvas"
          className="flex-1 overflow-x-auto overflow-y-hidden p-4"
        >
          {filtersActive && visibleCount === 0 && totalCount > 0 && (
            <div
              data-testid="summit-filters-empty"
              className="mb-3 flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2"
            >
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Ninguna card coincide con los filtros.
              </p>
              <button
                type="button"
                onClick={() => setParams({ text: null, tags: null })}
                className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                Limpiar filtros
              </button>
            </div>
          )}
          <div className="flex items-start gap-3 h-full">
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragEnd={handleDragEnd}
            >
              {visibleColumns.map((column) => (
              <ColumnDropZone
                key={column.id}
                columnId={column.id}
                label={column.name}
                className="group flex flex-col w-72 shrink-0 max-h-full rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
              >
                <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800">
                  <ColumnDragHandle columnId={column.id}>
                    <h2 className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                      {column.name}
                    </h2>
                    {column.isDone && (
                      <span
                        title="Columna final"
                        className="text-[10px] uppercase tracking-wide text-green-700 dark:text-green-400"
                      >
                        final
                      </span>
                    )}
                  </ColumnDragHandle>
                  <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">
                    {filtersActive ? `${column.cards.length}/${column.total}` : column.cards.length}
                  </span>
                  <ColumnMenu
                    name={column.name}
                    isDone={column.isDone}
                    canDelete={columns.length > 1}
                    onRename={(name) =>
                      void run(() => api.updateColumn(column.id, { name }))
                    }
                    onToggleDone={() =>
                      void run(() =>
                        api.updateColumn(column.id, { isDone: !column.isDone })
                      )
                    }
                    onDelete={() => requestDelete(column)}
                  />
                </div>

                <ColumnBodyDropZone
                  columnId={column.id}
                  className="flex-1 overflow-y-auto p-2 space-y-2"
                >
                  {column.cards.length === 0 &&
                  archivedCardsForColumn(column.id).length === 0 ? (
                    <p className="text-xs text-gray-400 dark:text-gray-500 px-1 py-2">
                      Sin cards
                    </p>
                  ) : (
                    column.cards.map((card) => (
                      <DraggableCard
                        key={card.id}
                        cardId={card.id}
                        onOpen={() =>
                          router.push(`/summit/card/${card.id}`, { scroll: false })
                        }
                        className="flex items-start gap-2 rounded-md border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/60 px-2 py-1.5 text-sm text-gray-900 dark:text-gray-100 cursor-grab"
                      >
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar card ${card.title || "sin título"}`}
                          checked={selection.includes(card.id)}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelection(card.id)}
                          className="mt-0.5 accent-blue-600"
                        />
                        <span className="flex-1 truncate">
                          {card.title || (
                            <span className="text-gray-400 dark:text-gray-500">Sin título</span>
                          )}
                        </span>
                        <CardIndicators card={card} />
                      </DraggableCard>
                    ))
                  )}
                  {archivedCardsForColumn(column.id).map((card) => (
                    <div
                      key={card.id}
                      data-archived="true"
                      className="flex items-start gap-2 rounded-md border border-dashed border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/30 px-2 py-1.5 text-sm text-gray-400 dark:text-gray-500 opacity-60"
                    >
                      <span
                        title="Archivada"
                        className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400"
                      >
                        archivada
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(`/summit/card/${card.id}`, { scroll: false })
                        }
                        className="flex-1 truncate text-left"
                      >
                        {card.title ||
                          <span className="text-gray-400 dark:text-gray-500">Sin título</span>}
                      </button>
                      {/* board.md R13–R15, X7: solo desarchivar y borrar. */}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => void run(() => api.unarchiveCard(card.id))}
                        aria-label={`Desarchivar card ${card.title || "sin título"}`}
                        className="text-[10px] uppercase tracking-wide hover:text-gray-900 dark:hover:text-gray-100"
                      >
                        Desarchivar
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setPendingArchivedDelete(card)}
                        aria-label={`Borrar card ${card.title || "sin título"}`}
                        className="text-[10px] uppercase tracking-wide text-red-600 dark:text-red-400"
                      >
                        Borrar
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      void run(() => api.createCard({ columnId: column.id }))
                    }
                    aria-label={`Nueva card en ${column.name}`}
                    className="w-full text-left text-xs text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 px-1 py-1"
                  >
                    + Card
                  </button>
                </ColumnBodyDropZone>
              </ColumnDropZone>
              ))}
            </DndContext>

            <div className="w-72 shrink-0">
              {adding ? (
                <input
                  ref={addInputRef}
                  value={newName}
                  maxLength={50}
                  aria-label="Nombre de la nueva columna"
                  onChange={(e) => setNewName(e.target.value)}
                  onBlur={() => void submitColumn()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitColumn();
                    if (e.key === "Escape") {
                      setAdding(false);
                      setNewName("");
                    }
                  }}
                  className="w-full text-sm rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 outline-none"
                  placeholder="Nombre de la columna"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  aria-label="Nueva columna"
                  className="w-full text-sm rounded-lg border border-dashed border-gray-300 dark:border-gray-700 px-3 py-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                >
                  +
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {selection.length > 0 && (
        <div
          role="region"
          aria-label="Acciones de la selección"
          className="flex items-center gap-3 px-4 py-2 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
        >
          <span className="text-xs text-gray-600 dark:text-gray-300">
            {selection.length} seleccionada(s)
          </span>
          <button
            type="button"
            disabled={isPending}
            onClick={() => void archiveSelected()}
            className="text-xs px-2 py-1 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40"
          >
            Archivar
          </button>
          <button
            type="button"
            onClick={() => setSelection([])}
            className="text-xs px-2 py-1 text-gray-600 dark:text-gray-300 hover:underline"
          >
            Deseleccionar todo
          </button>
        </div>
      )}

      {deleting && (
        <ConfirmDialog
          title={`Borrar columna «${deleting.name}»`}
          confirmLabel="Borrar"
          isPending={isPending}
          onCancel={() => {
            setDeleting(null);
            setMoveTo("");
          }}
          onConfirm={() => void confirmDelete()}
          body={
            deleting.cards.length > 0 ? (
              <div className="space-y-2">
                <p>
                  La columna tiene {deleting.cards.length} card(s). Elige a qué columna se
                  mueven.
                </p>
                <select
                  value={moveTo}
                  aria-label="Columna destino"
                  onChange={(e) => setMoveTo(e.target.value)}
                  className="w-full text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1.5"
                >
                  <option value="">Selecciona una columna…</option>
                  {destinationOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              "Esta columna está vacía. Se borrará de forma definitiva."
            )
          }
        />
      )}

      {pendingArchivedDelete && (
        <ConfirmDialog
          title={`Borrar card «${pendingArchivedDelete.title || "sin título"}»`}
          confirmLabel="Borrar"
          isPending={isPending}
          onCancel={() => setPendingArchivedDelete(null)}
          onConfirm={() => {
            const card = pendingArchivedDelete;
            setPendingArchivedDelete(null);
            void run(() => api.deleteCards([card.id]));
          }}
          body="El borrado es definitivo y no se puede deshacer."
        />
      )}
    </div>
  );
}
