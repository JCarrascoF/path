"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import AppSwitcher from "@/components/AppSwitcher";
import { CommandPaletteButton } from "@/components/CommandPalette";
import { TagManagerButton } from "@/components/TagManagerModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import FilterBar from "./FilterBar";
import { Badge } from "@/components/ui/Badge";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { useTopbarSwipe } from "@/lib/useTopbarSwipe";
import { Input, Select } from "@/components/ui/Input";
import { AlertBanner, EmptyState } from "@/components/ui/EmptyState";
import { api, type SummitBoard, type SummitCard, type SummitColumn } from "@/lib/api";
import type { SetBoardParams } from "./SummitBoardRoute";

import CardIndicators from "./CardIndicators";
import CardMenu from "./CardMenu";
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
  const [pendingDeleteCard, setPendingDeleteCard] = useState<SummitCard | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [activeMobileColId, setActiveMobileColId] = useState<string | null>(null);
  const [addingCardColId, setAddingCardColId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState("");
  const addCardInputRef = useRef<HTMLInputElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topbarSwipe = useTopbarSwipe("summit", rootRef);

  const showArchived = archived === "1";
  const sortOrder = isSummitOrder(order) ? order : "manual";

  const load = useCallback(async () => {
    try {
      setBoard(await api.getBoard({ includeArchived: showArchived, order: sortOrder }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("summit.errorLoadBoard"));
    }
  }, [showArchived, sortOrder, t]);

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

  useEffect(() => {
    if (addingCardColId) addCardInputRef.current?.focus();
  }, [addingCardColId]);

  const submitInlineCard = async (columnId: string) => {
    const title = newCardTitle.trim();
    setAddingCardColId(null);
    setNewCardTitle("");
    await run(() =>
      api.createCard({ columnId, ...(title ? { title } : {}) })
    );
  };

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
    <div
      ref={rootRef}
      data-app="summit"
      className="flex h-dvh flex-col overflow-hidden bg-canvas"
    >
      <header
        {...topbarSwipe}
        className="topbar-safe fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 border-b border-subtle bg-topbar px-3 md:px-4"
      >
        <div className="flex items-center gap-2 md:gap-3">
          <AppSwitcher current={{ label: "Summit", path: "/summit" }} />
          <Button
            variant={showArchived ? "primary" : "secondary"}
            size="xs"
            aria-pressed={showArchived}
            onClick={() => {
              setSelection([]);
              setParams({ archived: showArchived ? null : "1" });
            }}
          >
            {showArchived ? "Ocultar archivadas" : "Ver archivadas"}
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {error && <AlertBanner>{error}</AlertBanner>}
          <TagManagerButton />
          <CommandPaletteButton />
        </div>
      </header>
      <div className="topbar-safe shrink-0" aria-hidden="true" />

      {!board && !error && (
        <div className="p-4">
          <EmptyState>Cargando tablero…</EmptyState>
        </div>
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

      {board && visibleColumns.length > 0 && (
        <div
          data-testid="summit-mobile-column-tabs"
          className="content-enter flex md:hidden items-center gap-1.5 overflow-x-auto border-b border-subtle bg-surface-subtle/50 px-3 py-1.5"
        >
          {visibleColumns.map((column, idx) => {
            const isCurrent =
              activeMobileColId ? activeMobileColId === column.id : idx === 0;
            return (
              <button
                key={column.id}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => {
                  setActiveMobileColId(column.id);
                  const el = document.querySelector(`[data-column-id="${column.id}"]`);
                  el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                }}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isCurrent
                    ? "border-transparent bg-surface-inverse text-text-inverse"
                    : "border-subtle bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                }`}
              >
                {column.name} ({column.cards.length})
              </button>
            );
          })}
        </div>
      )}

      {board && (
        <div
          data-testid="summit-canvas"
          onScroll={(e) => {
            const container = e.currentTarget;
            const center = container.scrollLeft + container.clientWidth / 2;
            const cols = container.querySelectorAll<HTMLElement>("[data-column-id]");
            let closestId: string | null = null;
            let closestDist = Infinity;
            cols.forEach((col) => {
              const colCenter = col.offsetLeft + col.offsetWidth / 2;
              const dist = Math.abs(colCenter - center);
              if (dist < closestDist) {
                closestDist = dist;
                closestId = col.dataset.columnId ?? null;
              }
            });
            if (closestId) setActiveMobileColId(closestId);
          }}
          className="content-enter flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden p-3 md:snap-none md:p-4"
        >
          {filtersActive && visibleCount === 0 && totalCount > 0 && (
            <div
              data-testid="summit-filters-empty"
              className="mb-3 flex items-center gap-3 rounded-lg border border-subtle bg-surface px-3 py-2"
            >
              <p className="text-sm text-ink-secondary">
                Ninguna card coincide con los filtros.
              </p>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setParams({ text: null, tags: null })}
              >
                Limpiar filtros
              </Button>
            </div>
          )}
          <div className="flex h-full items-start gap-3">
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragStart={(e: DragStartEvent) => setActiveDragId(String(e.active.id))}
              onDragCancel={() => setActiveDragId(null)}
              onDragEnd={(e) => {
                setActiveDragId(null);
                void handleDragEnd(e);
              }}
            >
              {visibleColumns.map((column) => (
              <ColumnDropZone
                key={column.id}
                columnId={column.id}
                label={column.name}
                className="group flex max-h-full w-[calc(100vw-1.5rem)] shrink-0 snap-center flex-col overflow-hidden rounded-xl border border-subtle bg-surface shadow-sm md:w-72 md:snap-align-none"
              >
                <div className="flex items-center gap-2 border-b border-subtle bg-surface-subtle/50 px-3 py-2.5">
                  <ColumnDragHandle columnId={column.id}>
                    <h2 className="truncate text-sm font-medium text-ink-primary">
                      {column.name}
                    </h2>
                    {column.isDone && (
                      <span
                        title={t("summit.doneColumn")}
                        className="text-[11px] uppercase tracking-wide text-success"
                      >
                        {t("summit.doneColumn")}
                      </span>
                    )}
                  </ColumnDragHandle>
                  <span className="ml-auto text-xs text-ink-muted">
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
                  className="flex-1 space-y-2 overflow-y-auto p-2"
                >
                  {column.cards.length === 0 &&
                  archivedCardsForColumn(column.id).length === 0 ? (
                    <p className="px-1 py-2 text-xs text-ink-muted">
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
                        className="group/card flex cursor-grab items-start gap-2 rounded-lg border border-subtle bg-surface-subtle px-2.5 py-2 text-sm text-ink-primary shadow-sm transition-all hover:-translate-y-[1px] hover:bg-surface-hover hover:shadow"
                      >
                        {selection.length > 0 && (
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar card ${card.title || "sin título"}`}
                            checked={selection.includes(card.id)}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                            onChange={() => toggleSelection(card.id)}
                            className={`mt-0.5 rounded accent-blue-600 ${FOCUS_RING}`}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="flex-1 truncate">
                              {card.title || (
                                <span className="text-ink-muted">Sin título</span>
                              )}
                            </span>
                            <CardIndicators card={card} />
                          </div>
                          {card.tags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {card.tags.map((tag) => (
                                <Badge key={tag.id} variant="accent">
                                  {tag.name}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <CardMenu
                          title={card.title}
                          selected={selection.includes(card.id)}
                          disabled={isPending}
                          columns={board.columns}
                          currentColumnId={column.id}
                          onToggleSelect={() => toggleSelection(card.id)}
                          onMoveToColumn={(targetColId) =>
                            void run(() =>
                              api.moveCard(card.id, { columnId: targetColId, position: 0 })
                            )
                          }
                          onArchive={() => void run(() => api.archiveCards([card.id]))}
                          onDelete={() => setPendingDeleteCard(card)}
                        />
                      </DraggableCard>
                    ))
                  )}
                  {archivedCardsForColumn(column.id).map((card) => (
                    <div
                      key={card.id}
                      data-archived="true"
                      className="flex items-start gap-2 rounded-md border border-dashed border-subtle bg-surface-subtle/60 px-2 py-1.5 text-sm text-ink-muted opacity-60"
                    >
                      <span
                        title={t("summit.archivedBadge")}
                        className="text-[11px] uppercase tracking-wide text-ink-muted"
                      >
                        {t("summit.archivedBadge")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(`/summit/card/${card.id}`, { scroll: false })
                        }
                        className={`flex-1 truncate rounded text-left ${FOCUS_RING}`}
                      >
                        {card.title ||
                          <span className="text-ink-muted">Sin título</span>}
                      </button>
                      {/* board.md R13–R15, X7: solo desarchivar y borrar. */}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => void run(() => api.unarchiveCard(card.id))}
                        aria-label={`Desarchivar card ${card.title || "sin título"}`}
                        className={`rounded text-[11px] uppercase tracking-wide hover:text-ink-primary ${FOCUS_RING}`}
                      >
                        Desarchivar
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setPendingDeleteCard(card)}
                        aria-label={`Borrar card ${card.title || "sin título"}`}
                        className={`rounded text-[11px] uppercase tracking-wide text-danger ${FOCUS_RING}`}
                      >
                        Borrar
                      </button>
                    </div>
                  ))}
                  {addingCardColId === column.id ? (
                    <Input
                      ref={addCardInputRef}
                      uiSize="xs"
                      value={newCardTitle}
                      placeholder={t("summit.newCardPlaceholder")}
                      aria-label={t("summit.newCardPlaceholder")}
                      onChange={(e) => setNewCardTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void submitInlineCard(column.id);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setAddingCardColId(null);
                          setNewCardTitle("");
                        }
                      }}
                      onBlur={() => {
                        if (newCardTitle.trim()) {
                          void submitInlineCard(column.id);
                        } else {
                          setAddingCardColId(null);
                        }
                      }}
                      className="w-full"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNewCardTitle("");
                        setAddingCardColId(column.id);
                      }}
                      aria-label={`Nueva card en ${column.name}`}
                      className={`flex w-full items-center gap-1 rounded-md px-1 py-1 text-left text-xs text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t("summit.addCard")}</span>
                    </button>
                  )}
                </ColumnBodyDropZone>
              </ColumnDropZone>
              ))}
              <DragOverlay dropAnimation={{ duration: 150, easing: "ease" }}>
                {(() => {
                  if (!activeDragId) return null;
                  if (activeDragId.startsWith(CARD_DRAG)) {
                    const id = activeDragId.slice(CARD_DRAG.length);
                    const card = columns.flatMap((c) => c.cards).find((c) => c.id === id);
                    if (!card) return null;
                    return (
                      <div className="flex w-64 rotate-1 scale-[1.02] cursor-grabbing items-start gap-2 rounded-md border border-default bg-surface px-2.5 py-2 text-sm text-ink-primary shadow-lg">
                        <span className="flex-1 truncate">
                          {card.title || <span className="text-ink-muted">Sin título</span>}
                        </span>
                        <CardIndicators card={card} />
                      </div>
                    );
                  }
                  if (activeDragId.startsWith(COL_DRAG)) {
                    const id = activeDragId.slice(COL_DRAG.length);
                    const col = columns.find((c) => c.id === id);
                    if (!col) return null;
                    return (
                      <div className="w-72 rounded-lg border border-default bg-surface px-3 py-2 text-sm font-medium text-ink-primary shadow-lg">
                        {col.name}
                      </div>
                    );
                  }
                  return null;
                })()}
              </DragOverlay>
            </DndContext>

            <div className="w-72 shrink-0">
              {adding ? (
                <Input
                  ref={addInputRef}
                  value={newName}
                  maxLength={50}
                  aria-label={t("summit.newColumnName")}
                  onChange={(e) => setNewName(e.target.value)}
                  onBlur={() => void submitColumn()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitColumn();
                    if (e.key === "Escape") {
                      setAdding(false);
                      setNewName("");
                    }
                  }}
                  className="w-full"
                  placeholder={t("summit.columnName")}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  aria-label={t("summit.newColumn")}
                  className={`flex w-full items-center justify-center rounded-lg border border-dashed border-default px-3 py-2 text-sm text-ink-muted hover:text-ink-primary ${FOCUS_RING}`}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {selection.length > 0 && (
        <div
          role="region"
          aria-label={t("summit.actionsSelection")}
          className="flex items-center gap-3 border-t border-subtle bg-surface px-4 py-2"
        >
          <span className="text-xs text-ink-secondary">
            {t("summit.selectedCount").replace("{count}", String(selection.length))}
          </span>
          <Button
            variant="secondary"
            size="xs"
            disabled={isPending}
            onClick={() => void archiveSelected()}
          >
            {t("summit.archive")}
          </Button>
          <Button
            variant="link"
            size="xs"
            onClick={() => setSelection([])}
          >
            {t("summit.deselectAll")}
          </Button>
        </div>
      )}

      {deleting && (
        <ConfirmDialog
          title={t("summit.deleteColumnTitle").replace("{name}", deleting.name)}
          confirmLabel={t("haze.confirm")}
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
                  {t("summit.deleteColumnMoveBody").replace("{count}", String(deleting.cards.length))}
                </p>
                <Select
                  value={moveTo}
                  aria-label={t("summit.destColumn")}
                  onChange={(e) => setMoveTo(e.target.value)}
                  className="w-full"
                >
                  <option value="">{t("summit.selectColumn")}</option>
                  {destinationOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              t("summit.deleteColumnEmptyBody")
            )
          }
        />
      )}

      {pendingDeleteCard && (
        <ConfirmDialog
          title={t("summit.deleteCardTitle").replace(
            "{title}",
            pendingDeleteCard.title || t("summit.cardUntitled")
          )}
          confirmLabel={t("haze.confirm")}
          isPending={isPending}
          onCancel={() => setPendingDeleteCard(null)}
          onConfirm={() => {
            const card = pendingDeleteCard;
            setPendingDeleteCard(null);
            setSelection((prev) => prev.filter((id) => id !== card.id));
            void run(() => api.deleteCard(card.id));
          }}
          body={t("summit.deleteCardBody")}
        />
      )}
    </div>
  );
}
