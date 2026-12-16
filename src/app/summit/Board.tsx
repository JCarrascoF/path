"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  closestCenter,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  DND_OVERLAY_CLASS,
  DND_TRANSITION_CLASS,
  getDndDropAnimation,
  useDndSensors,
} from "@/lib/dnd";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import AppSwitcher from "@/components/AppSwitcher";
import { CommandPaletteButton } from "@/components/CommandPalette";
import ConfirmDialog from "@/components/ConfirmDialog";
import FilterBar from "./FilterBar";
import { Badge } from "@/components/ui/Badge";
import { TagBadge } from "@/components/TagBadge";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";
import { useSummitCardPrefs, summitIndicatorVisibility } from "@/lib/summitPrefs";
import { contentFontStyle } from "@/lib/theme";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { useTopbarSwipe } from "@/lib/useTopbarSwipe";
import { Input, Select } from "@/components/ui/Input";
import { AlertBanner, EmptyState } from "@/components/ui/EmptyState";
import {
  api,
  type SummitBoard,
  type SummitCard,
  type SummitColumn,
  type SummitPriority,
  type Tag,
} from "@/lib/api";
import type { SetBoardParams } from "./SummitBoardRoute";

import BatchBar from "./BatchBar";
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
import { dragPreviewShift } from "./dragPreview";

const PRIORITY_BORDER: Record<string, string> = {
  low: "border-l-[3px] border-l-emerald-500",
  medium: "border-l-[3px] border-l-amber-500",
  high: "border-l-[3px] border-l-red-500",
};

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
  const [pendingBatchDelete, setPendingBatchDelete] = useState(false);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [cardTarget, setCardTarget] = useState<{ columnId: string; position: number } | null>(null);
  const cardTargetRef = useRef<{ columnId: string; position: number } | null>(null);
  const cardDragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [dragCardHeight, setDragCardHeight] = useState(0);
  const [dragCardWidth, setDragCardWidth] = useState(0);
  const [dragColWidth, setDragColWidth] = useState(0);
  const [colTargetPos, setColTargetPos] = useState<number | null>(null);
  const colSlotCentersRef = useRef<number[]>([]);
  const colDragStartXRef = useRef<number | null>(null);
  const [lastDragKind, setLastDragKind] = useState<"card" | "col" | null>(null);
  const [activeMobileColId, setActiveMobileColId] = useState<string | null>(null);
  const [addingCardColId, setAddingCardColId] = useState<string | null>(null);
  const [newCardTitle, setNewCardTitle] = useState("");
  const addCardInputRef = useRef<HTMLInputElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { t } = useI18n();
  const [tagLuminanceCap] = useTagLuminanceCap();
  const [cardPrefs] = useSummitCardPrefs();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topbarSwipe = useTopbarSwipe("summit", rootRef);

  const showArchived = archived === "1";
  const sortOrder = isSummitOrder(order) ? order : "manual";

  const load = useCallback(async () => {
    try {
      const [nextBoard, nextTags] = await Promise.all([
        api.getBoard({ includeArchived: showArchived, order: sortOrder }),
        api.getTags(),
      ]);
      setBoard(nextBoard);
      setAllTags(nextTags);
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

  const unarchiveSelected = async () => {
    const ids = selection;
    setSelection([]);
    await run(() => api.unarchiveCards(ids));
  };

  const moveSelectedToColumn = async (columnId: string) => {
    const ids = columns
      .flatMap((c) => c.cards)
      .filter((c) => selection.includes(c.id))
      .map((c) => c.id);
    if (ids.length === 0) return;
    await run(() => api.batchMoveCards({ ids, columnId }));
  };

  const setSelectedPriority = async (priority: SummitPriority | null) => {
    if (selection.length === 0) return;
    await run(() => api.batchUpdateCards({ ids: selection, priority }));
  };

  const setSelectedDueDate = async (dueDate: string | null) => {
    if (selection.length === 0) return;
    await run(() => api.batchUpdateCards({ ids: selection, dueDate }));
  };

  const updateSelectedTags = async (patch: {
    addTagIds?: string[];
    removeTagIds?: string[];
  }) => {
    if (selection.length === 0) return;
    await run(() => api.batchUpdateCards({ ids: selection, ...patch }));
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

  const columns = useMemo(() => board?.columns ?? [], [board]);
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

  // R16: si tras editar en bloque una card deja de cumplir el filtro activo,
  // sale de la vista y de la selección.
  const visibleCardIdSet = new Set([
    ...visibleColumns.flatMap((c) => c.cards.map((card) => card.id)),
    ...archivedCards
      .filter((card) => matchesFilters(card, needle, filterTagIds))
      .map((card) => card.id),
  ]);
  const visibleIdsKey = Array.from(visibleCardIdSet).join(",");

  useEffect(() => {
    if (!board) return;
    setSelection((prev) => {
      const next = prev.filter((id) => visibleCardIdSet.has(id));
      return next.length === prev.length ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, visibleIdsKey]);

  // Esc limpia la selección cuando no hay un diálogo o input inline abierto (R15).
  useEffect(() => {
    if (selection.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (deleting || pendingDeleteCard || pendingBatchDelete || adding || addingCardColId) return;
      setSelection([]);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selection.length, deleting, pendingDeleteCard, pendingBatchDelete, adding, addingCardColId]);

  const selectedCards = [
    ...visibleColumns.flatMap((c) => c.cards),
    ...archivedCards.filter((c) => matchesFilters(c, needle, filterTagIds)),
  ].filter((c) => selection.includes(c.id));
  const destinationOptions = deleting
    ? columns.filter((c) => c.id !== deleting.id)
    : [];

  // Mouse: umbral corto. Táctil: pulsación larga para no secuestrar el scroll
  // horizontal del canvas (board.md R4, technical.md §4).
  const sensors = useDndSensors();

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

  /** IDs que se mueven en un arrastre de card (bloque seleccionado o card individual). */
  const movingIdsForDrag = (movedCardId: string): string[] => {
    if (selection.includes(movedCardId) && selection.length > 1) {
      return columns
        .flatMap((c) => c.cards)
        .filter((c) => selection.includes(c.id))
        .map((c) => c.id);
    }
    return [movedCardId];
  };

  /** Posición final de una card o bloque arrastrado (índice entre las demás cards). */
  const cardDropTarget = (
    movedCardId: string,
    overId: string
  ): { columnId: string; position: number } | null => {
    const movingSet = new Set(movingIdsForDrag(movedCardId));
    if (overId.startsWith(CARD_DROP)) {
      const overCardId = overId.slice(CARD_DROP.length);
      if (movingSet.has(overCardId)) return null;
      const column = columns.find((c) => c.cards.some((card) => card.id === overCardId));
      if (!column) return null;
      const others = column.cards.filter((card) => !movingSet.has(card.id));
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
        position: column.cards.filter((card) => !movingSet.has(card.id)).length,
      };
    }
    return null;
  };

  /**
   * Actualiza `board` de forma optimista al soltar una o varias cards para que
   * `activeNode` ya ocupe su hueco destino y `DragOverlay` anime desde el
   * puntero hasta el destino (design-system.md R11).
   */
  const applyOptimisticCardMove = (
    movingIds: string[],
    targetColumnId: string,
    targetPosition: number
  ) => {
    const movingSet = new Set(movingIds);
    setBoard((prev) => {
      if (!prev) return prev;
      const targetCol = prev.columns.find((c) => c.id === targetColumnId);
      if (!targetCol) return prev;
      const cardById = new Map(
        prev.columns.flatMap((c) => c.cards).map((c) => [c.id, c])
      );
      const nowIso = new Date().toISOString();
      const movedCards = movingIds
        .map((id) => cardById.get(id))
        .filter((c): c is SummitCard => Boolean(c))
        .map((c) => ({
          ...c,
          columnId: targetColumnId,
          completedAt: targetCol.isDone ? c.completedAt ?? nowIso : null,
        }));
      if (movedCards.length === 0) return prev;
      return {
        ...prev,
        columns: prev.columns.map((col) => {
          const remaining = col.cards.filter((c) => !movingSet.has(c.id));
          if (col.id !== targetColumnId) {
            return remaining.length === col.cards.length
              ? col
              : { ...col, cards: remaining };
          }
          const nextCards = [...remaining];
          if (sortOrder === "manual") {
            const clamped = Math.max(0, Math.min(targetPosition, nextCards.length));
            nextCards.splice(clamped, 0, ...movedCards);
          } else {
            nextCards.push(...movedCards);
          }
          return { ...col, cards: nextCards };
        }),
      };
    });
  };

  const handleDragEnd = (
    event: DragEndEvent,
    resolvedCardTarget: { columnId: string; position: number } | null
  ) => {
    const { active, over } = event;
    const activeId = String(active.id);
    const overId = over ? String(over.id) : null;
    if (overId && activeId === overId) return;

    // El drag de columnas lo gestiona el wrapper `onDragEnd` del `DndContext`
    // (posición derivada del puntero); aquí solo hay drag de cards.
    if (activeId.startsWith(CARD_DRAG)) {
      const movedCardId = activeId.slice(CARD_DRAG.length);
      const movingIds = movingIdsForDrag(movedCardId);
      const target =
        resolvedCardTarget ?? (overId ? cardDropTarget(movedCardId, overId) : null);
      if (!target) return;
      if (movingIds.length > 1) {
        const allInTarget = movingIds.every((id) => {
          const col = columns.find((c) => c.cards.some((card) => card.id === id));
          return col?.id === target.columnId;
        });
        if (sortOrder !== "manual" && allInTarget) return;
        applyOptimisticCardMove(movingIds, target.columnId, target.position);
        void run(() =>
          api.batchMoveCards({
            ids: movingIds,
            columnId: target.columnId,
            position: sortOrder === "manual" ? target.position : undefined,
          })
        );
        return;
      }
      // Con un orden distinto de `Manual` el arrastre solo cambia de columna.
      const source = columns.find((c) => c.cards.some((card) => card.id === movedCardId));
      if (sortOrder !== "manual" && source?.id === target.columnId) return;
      applyOptimisticCardMove(movingIds, target.columnId, target.position);
      void run(() =>
        api.moveCard(movedCardId, { columnId: target.columnId, position: target.position })
      );
    }
  };

  const movedCardId = activeDragId?.startsWith(CARD_DRAG)
    ? activeDragId.slice(CARD_DRAG.length)
    : null;
  const sourceCardColumn = movedCardId
    ? columns.find((c) => c.cards.some((card) => card.id === movedCardId)) ?? null
    : null;
  const rawDragTarget =
    movedCardId
      ? cardTarget ?? (dragOverId ? cardDropTarget(movedCardId, dragOverId) : null)
      : null;
  const dragTarget =
    rawDragTarget && !(sortOrder !== "manual" && sourceCardColumn?.id === rawDragTarget.columnId)
      ? rawDragTarget
      : null;
  const movedColId = activeDragId?.startsWith(COL_DRAG)
    ? activeDragId.slice(COL_DRAG.length)
    : null;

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
          <div className="flex h-full items-start gap-3.5">
            <DndContext
              sensors={sensors}
              collisionDetection={collisionDetection}
              onDragStart={(e: DragStartEvent) => {
                const id = String(e.active.id);
                setActiveDragId(id);
                setDragOverId(null);
                if (id.startsWith(CARD_DRAG)) {
                  setLastDragKind("card");
                  setDragCardHeight(e.active.rect.current.initial?.height ?? 68);
                  setDragCardWidth(e.active.rect.current.initial?.width ?? 0);
                  const activator = e.activatorEvent;
                  cardDragStartRef.current =
                    activator && "clientX" in activator && "clientY" in activator
                      ? {
                          x: (activator as PointerEvent).clientX,
                          y: (activator as PointerEvent).clientY,
                        }
                      : null;
                  cardTargetRef.current = null;
                  setCardTarget(null);
                  setDragColWidth(0);
                  setColTargetPos(null);
                  colSlotCentersRef.current = [];
                } else if (id.startsWith(COL_DRAG)) {
                  setLastDragKind("col");
                  const colId = id.slice(COL_DRAG.length);
                  const colEl = document.querySelector<HTMLElement>(`[data-column-id="${colId}"]`);
                  setDragColWidth(colEl?.offsetWidth ?? 288);
                  setDragCardHeight(0);
                  setDragCardWidth(0);
                  const slotCenters = visibleColumns.map((c) => {
                    const el = document.querySelector<HTMLElement>(`[data-column-id="${c.id}"]`);
                    if (!el) return 0;
                    const rect = el.getBoundingClientRect();
                    return rect.left + rect.width / 2;
                  });
                  colSlotCentersRef.current = slotCenters;
                  const activator = e.activatorEvent;
                  colDragStartXRef.current =
                    activator && "clientX" in activator
                      ? (activator as PointerEvent).clientX
                      : null;
                  setColTargetPos(visibleColumns.findIndex((c) => c.id === colId));
                } else {
                  setLastDragKind(null);
                  setDragCardHeight(0);
                  setDragCardWidth(0);
                  setDragColWidth(0);
                  setColTargetPos(null);
                  colSlotCentersRef.current = [];
                  colDragStartXRef.current = null;
                }
              }}
              onDragMove={(e) => {
                if (movedCardId) {
                  const start = cardDragStartRef.current;
                  const translated = e.active.rect.current.translated;
                  const pointer =
                    start !== null
                      ? { x: start.x + e.delta.x, y: start.y + e.delta.y }
                      : translated
                        ? {
                            x: translated.left + translated.width / 2,
                            y: translated.top + translated.height / 2,
                          }
                        : null;
                  if (!pointer) return;

                  let hoveredCol: (typeof visibleColumns)[number] | null = null;
                  let bestGapDist = 14;
                  for (const col of visibleColumns) {
                    const el = document.querySelector<HTMLElement>(`[data-column-id="${col.id}"]`);
                    if (!el) continue;
                    const rect = el.getBoundingClientRect();
                    if (pointer.y < rect.top - 24) continue;
                    if (pointer.x >= rect.left && pointer.x <= rect.right) {
                      hoveredCol = col;
                      break;
                    }
                    const dist =
                      pointer.x < rect.left ? rect.left - pointer.x : pointer.x - rect.right;
                    if (dist < bestGapDist) {
                      bestGapDist = dist;
                      hoveredCol = col;
                    }
                  }

                  const prevTarget = cardTargetRef.current;
                  if (!hoveredCol) {
                    if (prevTarget !== null) {
                      cardTargetRef.current = null;
                      setCardTarget(null);
                    }
                    return;
                  }

                  if (sortOrder !== "manual") {
                    const nextTarget =
                      sourceCardColumn?.id === hoveredCol.id
                        ? null
                        : { columnId: hoveredCol.id, position: hoveredCol.cards.length };
                    if (
                      nextTarget?.columnId !== prevTarget?.columnId ||
                      nextTarget?.position !== prevTarget?.position
                    ) {
                      cardTargetRef.current = nextTarget;
                      setCardTarget(nextTarget);
                    }
                    return;
                  }

                  const movingSet = new Set(movingIdsForDrag(movedCardId));
                  const others = hoveredCol.cards.filter((c) => !movingSet.has(c.id));
                  if (others.length === 0) {
                    if (prevTarget?.columnId !== hoveredCol.id || prevTarget?.position !== 0) {
                      const nextTarget = { columnId: hoveredCol.id, position: 0 };
                      cardTargetRef.current = nextTarget;
                      setCardTarget(nextTarget);
                    }
                    return;
                  }

                  const colEl = document.querySelector<HTMLElement>(
                    `[data-column-id="${hoveredCol.id}"]`
                  );
                  const colBodyEl = colEl?.querySelector<HTMLElement>("[data-col-body]");
                  const colBodyRect = colBodyEl?.getBoundingClientRect();
                  const thresholds: number[] = [];
                  for (let i = 0; i < others.length; i++) {
                    const c = others[i];
                    const el = document.querySelector<HTMLElement>(`[data-card-id="${c.id}"]`);
                    if (!el || !colBodyEl || !colBodyRect) {
                      thresholds.push(thresholds[i - 1] ?? pointer.y);
                      continue;
                    }
                    const unshiftedTop = colBodyRect.top + el.offsetTop - colBodyEl.scrollTop;
                    thresholds.push(unshiftedTop + el.offsetHeight * 0.65);
                  }

                  let nextPos: number;
                  if (prevTarget?.columnId === hoveredCol.id) {
                    const margin = 4;
                    nextPos = Math.min(prevTarget.position, others.length);
                    while (nextPos < others.length && pointer.y > thresholds[nextPos] + margin) {
                      nextPos++;
                    }
                    while (nextPos > 0 && pointer.y <= thresholds[nextPos - 1] - margin) {
                      nextPos--;
                    }
                  } else {
                    nextPos = 0;
                    while (nextPos < others.length && pointer.y > thresholds[nextPos]) {
                      nextPos++;
                    }
                  }

                  if (prevTarget?.columnId !== hoveredCol.id || prevTarget?.position !== nextPos) {
                    const nextTarget = { columnId: hoveredCol.id, position: nextPos };
                    cardTargetRef.current = nextTarget;
                    setCardTarget(nextTarget);
                  }
                  return;
                }

                if (!movedColId || colTargetPos === null) return;
                const startX = colDragStartXRef.current;
                const pointerX =
                  startX !== null
                    ? startX + e.delta.x
                    : e.active.rect.current.translated
                      ? e.active.rect.current.translated.left +
                        e.active.rect.current.translated.width / 2
                      : null;
                if (pointerX === null) return;
                const centers = colSlotCentersRef.current;
                const margin = dragColWidth * 0.1;
                let nextPos = colTargetPos;
                while (
                  nextPos < centers.length - 1 &&
                  pointerX >= centers[nextPos + 1] - margin
                ) {
                  nextPos++;
                }
                while (nextPos > 0 && pointerX <= centers[nextPos - 1] + margin) {
                  nextPos--;
                }
                if (nextPos !== colTargetPos) {
                  setColTargetPos(nextPos);
                }
              }}
              onDragOver={(e: DragOverEvent) => {
                setDragOverId(e.over ? String(e.over.id) : null);
              }}
              onDragCancel={() => {
                setActiveDragId(null);
                setDragOverId(null);
                cardTargetRef.current = null;
                setCardTarget(null);
                cardDragStartRef.current = null;
                setDragCardHeight(0);
                setDragCardWidth(0);
                setDragColWidth(0);
                setColTargetPos(null);
                colSlotCentersRef.current = [];
                colDragStartXRef.current = null;
              }}
              onDragEnd={(e) => {
                const targetPos = colTargetPos;
                const resolvedCardTarget = cardTargetRef.current;
                setActiveDragId(null);
                setDragOverId(null);
                cardTargetRef.current = null;
                setCardTarget(null);
                cardDragStartRef.current = null;
                setDragCardHeight(0);
                setDragCardWidth(0);
                setDragColWidth(0);
                setColTargetPos(null);
                colSlotCentersRef.current = [];
                colDragStartXRef.current = null;
                if (String(e.active.id).startsWith(COL_DRAG) && targetPos !== null) {
                  const movedId = String(e.active.id).slice(COL_DRAG.length);
                  const sourceIdx = columns.findIndex((c) => c.id === movedId);
                  if (targetPos !== sourceIdx) {
                    setBoard((prev) => {
                      if (!prev) return prev;
                      const moved = prev.columns.find((c) => c.id === movedId);
                      if (!moved) return prev;
                      const nextCols = prev.columns.filter((c) => c.id !== movedId);
                      nextCols.splice(targetPos, 0, moved);
                      return { ...prev, columns: nextCols };
                    });
                    void run(() => api.moveColumn(movedId, targetPos));
                  }
                  return;
                }
                void handleDragEnd(e, resolvedCardTarget);
              }}
            >
              {visibleColumns.map((column, colIdx) => {
                const shiftX =
                  movedColId && colTargetPos !== null && dragColWidth > 0
                    ? dragPreviewShift({
                        cardIndex: colIdx,
                        isMovedCard: column.id === movedColId,
                        sourceIndex: visibleColumns.findIndex((c) => c.id === movedColId),
                        sameColumnAsTarget: true,
                        targetPosition: colTargetPos,
                        step: dragColWidth + 14,
                      })
                    : 0;
                return (
              <ColumnDropZone
                key={column.id}
                columnId={column.id}
                label={column.name}
                isDragging={movedColId === column.id}
                isReordering={movedColId !== null}
                style={shiftX ? { transform: `translateX(${shiftX}px)` } : undefined}
                wrapperClassName="flex max-h-full w-[calc(100vw-1.5rem)] shrink-0 snap-center md:min-w-72 md:max-w-[25rem] md:flex-1 md:snap-align-none"
                className="group flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-subtle bg-surface shadow-sm"
              >
                <div className="flex items-center gap-2 border-b border-subtle bg-surface-subtle/60 px-3 py-2.5">
                  <ColumnDragHandle columnId={column.id}>
                    <h2 className="truncate text-sm font-semibold text-ink-primary">
                      {column.name}
                    </h2>
                    {column.isDone && (
                      <Badge
                        variant="success"
                        title={t("summit.doneColumn")}
                        className="shrink-0"
                      >
                        {t("summit.doneColumn")}
                      </Badge>
                    )}
                  </ColumnDragHandle>
                  <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-muted">
                    {filtersActive ? `${column.cards.length}/${column.total}` : column.cards.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setNewCardTitle("");
                      setAddingCardColId(column.id);
                    }}
                    aria-label={`Añadir card rápida en ${column.name}`}
                    title={t("summit.addCard")}
                    className="h-6 w-6 shrink-0 p-0 text-ink-muted"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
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
                  isOverOverride={dragTarget?.columnId === column.id}
                  animatePadding={Boolean(movedCardId)}
                  style={
                    dragTarget &&
                    sortOrder === "manual" &&
                    dragTarget.columnId === column.id &&
                    sourceCardColumn?.id !== column.id &&
                    dragCardHeight > 0 &&
                    column.cards.length > 0
                      ? { paddingBottom: 10 + dragCardHeight + 8 }
                      : undefined
                  }
                  className="flex flex-1 flex-col gap-2 overflow-y-auto p-2.5"
                >
                  {column.cards.length === 0 &&
                  archivedCardsForColumn(column.id).length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-subtle/80 px-3 py-6 text-center">
                      <EmptyState className="text-xs">Sin cards</EmptyState>
                    </div>
                  ) : (
                    column.cards.map((card, cardIdx) => {
                      const showTags = cardPrefs.tags && card.tags.length > 0;
                      const indicators = summitIndicatorVisibility(card, cardPrefs);
                      const showIndicators =
                        indicators.dueDate ||
                        indicators.comments ||
                        indicators.attachments ||
                        indicators.sourceDoc;
                      const hasMeta = showTags || showIndicators;
                      const shiftY =
                        dragTarget && movedCardId && dragCardHeight > 0
                          ? dragPreviewShift({
                              cardIndex: cardIdx,
                              isMovedCard: card.id === movedCardId,
                              sourceIndex:
                                sourceCardColumn?.id === column.id
                                  ? column.cards.findIndex((c) => c.id === movedCardId)
                                  : -1,
                              sameColumnAsTarget: column.id === dragTarget.columnId,
                              targetPosition: dragTarget.position,
                              step: dragCardHeight + 8,
                            })
                          : 0;
                      const activeMovingIds = movedCardId ? movingIdsForDrag(movedCardId) : [];
                      return (
                      <DraggableCard
                        key={card.id}
                        cardId={card.id}
                        priority={cardPrefs.priority ? card.priority : null}
                        isBatchDragging={
                          activeMovingIds.length > 1 && activeMovingIds.includes(card.id)
                        }
                        style={shiftY ? { transform: `translateY(${shiftY}px)` } : undefined}
                        onOpen={(e) => {
                          if (e && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault();
                            toggleSelection(card.id);
                            return;
                          }
                          router.push(`/summit/card/${card.id}`, { scroll: false });
                        }}
                        className={`group/card flex cursor-grab flex-col gap-2 rounded-lg border bg-surface-subtle p-3 text-sm text-ink-primary shadow-sm ${
                          movedCardId
                            ? DND_TRANSITION_CLASS
                            : "transition-[opacity,box-shadow,border-color,background-color] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] motion-reduce:transition-none"
                        } [@media(hover:hover)]:hover:-translate-y-[1px] [@media(hover:hover)]:hover:bg-surface-hover [@media(hover:hover)]:hover:shadow ${
                          selection.includes(card.id) ? "border-interactive/60" : "border-subtle"
                        } ${
                          cardPrefs.priority && card.priority ? PRIORITY_BORDER[card.priority] ?? "" : ""
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {selection.length > 0 && (
                            <span
                              className="ground-tree-enter relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Seleccionar card ${card.title || "sin título"}`}
                                checked={selection.includes(card.id)}
                                onChange={() => toggleSelection(card.id)}
                                className={`peer h-4 w-4 cursor-pointer appearance-none rounded-[5px] border border-default bg-surface transition-colors duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] hover:border-accent/60 checked:border-accent checked:bg-accent ${FOCUS_RING}`}
                              />
                              <Check
                                className="pointer-events-none absolute h-2.5 w-2.5 stroke-[3] text-text-inverse opacity-0 transition-opacity duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] peer-checked:opacity-100"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                          <span
                            data-testid="card-title"
                            style={contentFontStyle()}
                            className="line-clamp-3 min-w-0 flex-1 break-words font-normal leading-snug text-ink-primary"
                          >
                            {card.title || (
                              <span className="font-normal text-ink-muted">Sin título</span>
                            )}
                          </span>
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
                        </div>
                        {hasMeta && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                            {showTags && (
                              <div className="flex flex-wrap gap-1">
                                {card.tags.map((tag) => (
                                  <TagBadge
                                    key={tag.id}
                                    tag={tag}
                                    luminanceCap={tagLuminanceCap}
                                  />
                                ))}
                              </div>
                            )}
                            {showIndicators && (
                              <div className="ml-auto">
                                <CardIndicators card={card} prefs={cardPrefs} />
                              </div>
                            )}
                          </div>
                        )}
                      </DraggableCard>
                      );
                    })
                  )}
                  {archivedCardsForColumn(column.id).map((card) => (
                    <div
                      key={card.id}
                      data-archived="true"
                      className="group/archived flex items-center gap-2 rounded-lg border border-dashed border-subtle bg-surface-subtle/60 px-2.5 py-2 text-sm text-ink-muted opacity-65"
                    >
                      <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar card ${card.title || "sin título"}`}
                          checked={selection.includes(card.id)}
                          onChange={() => toggleSelection(card.id)}
                          className={`peer h-4 w-4 cursor-pointer appearance-none rounded-[5px] border border-default bg-surface transition-[opacity,colors] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] hover:border-accent/60 checked:border-accent checked:bg-accent ${
                            selection.length > 0
                              ? "opacity-100"
                              : "opacity-0 [@media(hover:hover)]:group-hover/archived:opacity-100 focus-visible:opacity-100"
                          } ${FOCUS_RING}`}
                        />
                        <Check
                          className="pointer-events-none absolute h-2.5 w-2.5 stroke-[3] text-text-inverse opacity-0 transition-opacity duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] peer-checked:opacity-100"
                          aria-hidden="true"
                        />
                      </span>
                      <Badge variant="neutral" title={t("summit.archivedBadge")} className="shrink-0">
                        {t("summit.archivedBadge")}
                      </Badge>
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
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={isPending}
                        onClick={() => void run(() => api.unarchiveCard(card.id))}
                        aria-label={`Desarchivar card ${card.title || "sin título"}`}
                        className="px-1.5 py-0.5 text-[11px] uppercase tracking-wide"
                      >
                        Desarchivar
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={isPending}
                        onClick={() => setPendingDeleteCard(card)}
                        aria-label={`Borrar card ${card.title || "sin título"}`}
                        className="px-1.5 py-0.5 text-[11px] uppercase tracking-wide text-danger hover:text-danger"
                      >
                        Borrar
                      </Button>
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
                    <Button
                      variant="ghost"
                      size="xs"
                      style={
                        dragTarget &&
                        sortOrder === "manual" &&
                        dragTarget.columnId === column.id &&
                        sourceCardColumn?.id !== column.id &&
                        dragCardHeight > 0 &&
                        column.cards.length > 0
                          ? { transform: `translateY(${dragCardHeight + 8}px)` }
                          : undefined
                      }
                      onClick={() => {
                        setNewCardTitle("");
                        setAddingCardColId(column.id);
                      }}
                      aria-label={`Nueva card en ${column.name}`}
                      className={`w-full justify-start text-ink-muted hover:text-ink-primary ${
                        movedCardId ? DND_TRANSITION_CLASS : ""
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t("summit.addCard")}</span>
                    </Button>
                  )}
                </ColumnBodyDropZone>
              </ColumnDropZone>
                );
              })}
              <DragOverlay dropAnimation={lastDragKind === "col" ? null : getDndDropAnimation()}>
                {(() => {
                  if (!activeDragId) return null;
                  if (activeDragId.startsWith(CARD_DRAG)) {
                    const id = activeDragId.slice(CARD_DRAG.length);
                    const card = columns.flatMap((c) => c.cards).find((c) => c.id === id);
                    if (!card) return null;
                    const movingCount = movingIdsForDrag(id).length;
                    const showTags = cardPrefs.tags && card.tags.length > 0;
                    const indicators = summitIndicatorVisibility(card, cardPrefs);
                    const showIndicators =
                      indicators.dueDate ||
                      indicators.comments ||
                      indicators.attachments ||
                      indicators.sourceDoc;
                    const hasMeta = showTags || showIndicators;
                    return (
                      <div
                        style={dragCardWidth ? { width: dragCardWidth } : undefined}
                        className={`relative flex flex-col gap-2 rounded-lg p-3 text-sm text-ink-primary ${
                          dragCardWidth ? "" : "w-72"
                        } ${DND_OVERLAY_CLASS} ${
                          cardPrefs.priority && card.priority ? PRIORITY_BORDER[card.priority] ?? "" : ""
                        }`}
                      >
                        {movingCount > 1 && (
                          <Badge
                            variant="neutral"
                            className="absolute -right-2 -top-2 bg-interactive text-white shadow"
                          >
                            {movingCount}
                          </Badge>
                        )}
                        <span
                          style={contentFontStyle()}
                          className="line-clamp-3 break-words font-normal leading-snug text-ink-primary"
                        >
                          {card.title || (
                            <span className="font-normal text-ink-muted">Sin título</span>
                          )}
                        </span>
                        {hasMeta && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                            {showTags && (
                              <div className="flex flex-wrap gap-1">
                                {card.tags.map((tag) => (
                                  <TagBadge
                                    key={tag.id}
                                    tag={tag}
                                    luminanceCap={tagLuminanceCap}
                                  />
                                ))}
                              </div>
                            )}
                            {showIndicators && (
                              <div className="ml-auto">
                                <CardIndicators card={card} prefs={cardPrefs} />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  if (activeDragId.startsWith(COL_DRAG)) {
                    const id = activeDragId.slice(COL_DRAG.length);
                    const col = visibleColumns.find((c) => c.id === id);
                    if (!col) return null;
                    const previewCards = col.cards.slice(0, 3);
                    return (
                      <div className={`w-72 overflow-hidden rounded-xl ${DND_OVERLAY_CLASS}`}>
                        <div className="flex items-center gap-2 border-b border-subtle bg-surface-subtle/60 px-3 py-2.5">
                          <span className="truncate text-sm font-semibold text-ink-primary">
                            {col.name}
                          </span>
                          {col.isDone && (
                            <Badge variant="success" className="shrink-0">
                              {t("summit.doneColumn")}
                            </Badge>
                          )}
                          <span className="ml-auto shrink-0 text-xs font-medium text-ink-muted">
                            {col.cards.length}
                          </span>
                        </div>
                        {previewCards.length > 0 && (
                          <div className="flex flex-col gap-1.5 p-2.5">
                            {previewCards.map((c) => (
                              <div
                                key={c.id}
                                className="truncate rounded-md border border-subtle bg-surface-subtle px-2.5 py-1.5 text-xs text-ink-secondary"
                              >
                                {c.title || t("summit.cardUntitled")}
                              </div>
                            ))}
                            {col.cards.length > 3 && (
                              <span className="px-1 text-[11px] text-ink-muted">
                                +{col.cards.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}
              </DragOverlay>
            </DndContext>

            <div className="w-52 shrink-0 self-start">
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
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAdding(true)}
                  aria-label={t("summit.newColumn")}
                  className="w-full justify-center border-dashed bg-surface/60 text-ink-muted hover:text-ink-primary"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{t("summit.newColumn")}</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedCards.length > 0 && (
        <BatchBar
          selectedCards={selectedCards}
          hasArchived={archivedCards.some((c) => selection.includes(c.id))}
          columns={columns}
          allTags={allTags}
          isPending={isPending}
          onMoveToColumn={moveSelectedToColumn}
          onSetPriority={setSelectedPriority}
          onSetDueDate={setSelectedDueDate}
          onUpdateTags={updateSelectedTags}
          onArchive={archiveSelected}
          onUnarchive={unarchiveSelected}
          onRequestDelete={() => setPendingBatchDelete(true)}
          onClearSelection={() => setSelection([])}
        />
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

      {pendingBatchDelete && (
        <ConfirmDialog
          title={t("summit.deleteSelectedTitle").replace(
            "{count}",
            String(selection.length)
          )}
          confirmLabel={t("haze.confirm")}
          isPending={isPending}
          onCancel={() => setPendingBatchDelete(false)}
          onConfirm={() => {
            const ids = selection;
            setPendingBatchDelete(false);
            setSelection([]);
            void run(() => api.deleteCards(ids));
          }}
          body={t("summit.deleteCardBody")}
        />
      )}
    </div>
  );
}
