"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, type Haze, type HazeDesk } from "@/lib/api";
import FiltersBar, { type OverviewFilters } from "./FiltersBar";
import HazeCard, { getHazeContentWeight } from "../HazeCard";
import BatchBar from "./BatchBar";
import DeskSwitcher from "./DeskSwitcher";
import ProjectPicker from "../ProjectPicker";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  AutoTagActivityPanel,
  AutoTagActivityToggleButton,
} from "../AutoTagActivityIndicator";
import { useI18n } from "@/lib/i18n";
import { AlertBanner, EmptyState } from "@/components/ui/EmptyState";
import { unescapeMarkdown } from "@/lib/hazeLinkPreview";
import {
  computeDeskLayout,
  computeDisplacedNeighbors,
  paginateItemsIntoDesks,
  partitionDeskOverflow,
  resolveSmartSettlePosition,
  toNormalizedDeskPos,
} from "./deskLayout";

/**
 * Haze Overview — cuerpo de la vista (grid + filtros + batch), sin header.
 * - Grid responsive: 1/2/3-4 cols. Cards via HazeCard.
 * - Filtros via FiltersBar (texto fuzzy, tags tri-state, fecha).
 * - Selección persiste al cambiar filtros (R21).
 * - Scroll y filtros se conservan al volver (R22) — vía sessionStorage.
 * - Reutilizado bajo el overlay en Capture (capture.md §6, R22, I4).
 */

const FILTERS_KEY = "haze.overview.filters";
const SELECTION_KEY = "haze.overview.selection";
const ACTIVE_DESK_KEY = "haze.overview.activeDeskId";
export const TARGET_DESK_KEY = "haze.overview.targetDeskId";
export const TARGET_DESK_OVERFLOW_KEY = "haze.overview.targetDeskOverflow";

const DEFAULT_FILTERS: OverviewFilters = {
  q: "",
  tagsSelected: [],
  tagsExcluded: [],
  untagged: false,
  dateFrom: "",
  dateTo: "",
  last24h: false,
  last7d: false,
  sortBy: "custom",
};

function readActiveDeskId(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_DESK_KEY);
  } catch {
    return null;
  }
}

function readFilters(): OverviewFilters {
  try {
    const raw = sessionStorage.getItem(FILTERS_KEY);
    if (raw) return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch { /* noop */ }
  return DEFAULT_FILTERS;
}

function readSelection(): string[] {
  try {
    const raw = sessionStorage.getItem(SELECTION_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* noop */ }
  return [];
}

let hazesCount = 0;
let hazesCountListener: (() => void) | null = null;
const hazesCache = new Map<string, Haze>();

export function getCachedHaze(id: string): Haze | null {
  return hazesCache.get(id) ?? null;
}

function subscribeHazesCount(cb: () => void) {
  hazesCountListener = cb;
  return () => {
    if (hazesCountListener === cb) hazesCountListener = null;
  };
}

function getHazesCountSnapshot() {
  return hazesCount;
}

function emitHazesCount(count: number) {
  hazesCount = count;
  hazesCountListener?.();
}

export function useHazesCount() {
  return useSyncExternalStore(subscribeHazesCount, getHazesCountSnapshot, getHazesCountSnapshot);
}

export function OverviewView() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [hazes, setHazes] = useState<Haze[]>([]);
  const [desks, setDesks] = useState<HazeDesk[]>([]);
  const [activeDeskId, setActiveDeskId] = useState<string | null>(readActiveDeskId);
  const [aiInspectorOpen, setAiInspectorOpen] = useState(false);
  const [virtualPageIndex, setVirtualPageIndex] = useState(0);
  const [draggingHazeId, setDraggingHazeId] = useState<string | null>(null);
  const [groundDeskTarget, setGroundDeskTarget] = useState<string | null>(null);
  const [groupConfirmOpen, setGroupConfirmOpen] = useState(false);
  const [filters, setFilters] = useState<OverviewFilters>(readFilters);
  const [selected, setSelected] = useState<string[]>(readSelection);
  const ephemeralDeskIdRef = useRef<string | null>(null);
  const prevDeskIdsRef = useRef<string[]>([]);

  // Persistir filtros, selección y escritorio activo.
  useEffect(() => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
    setVirtualPageIndex(0);
  }, [filters]);
  useEffect(() => {
    sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selected));
  }, [selected]);
  useEffect(() => {
    if (activeDeskId) {
      sessionStorage.setItem(ACTIVE_DESK_KEY, activeDeskId);
    }
  }, [activeDeskId]);

  const loadSeqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const params: NonNullable<Parameters<typeof api.getHazes>[0]> = {};
    if (filters.q.trim()) params.q = filters.q.trim();
    if (filters.untagged) {
      params.untagged = true;
    } else {
      if (filters.tagsSelected.length) params.tagsSelected = [...filters.tagsSelected];
      if (filters.tagsExcluded.length) params.tagsExcluded = [...filters.tagsExcluded];
    }

    const dateFrom = filters.last24h
      ? new Date(Date.now() - 24 * 3600 * 1000).toISOString()
      : filters.last7d
        ? new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
        : filters.dateFrom;
    const dateTo = filters.last24h || filters.last7d ? new Date().toISOString() : filters.dateTo;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;

    try {
      const [list, deskList] = await Promise.all([api.getHazes(params), api.getHazeDesks()]);
      if (seq !== loadSeqRef.current) return;
      hazesCache.clear();
      list.forEach((h) => hazesCache.set(h.id, h));
      setHazes(list);
      setDesks(deskList);
      setActiveDeskId((prev) => {
        if (prev && deskList.some((d) => d.id === prev)) return prev;
        const oldIdx = prev ? prevDeskIdsRef.current.indexOf(prev) : 0;
        const fallbackIdx = Math.max(0, Math.min(oldIdx, deskList.length - 1));
        return deskList[fallbackIdx]?.id ?? null;
      });
      prevDeskIdsRef.current = deskList.map((d) => d.id);
      emitHazesCount(list.length);
      setError(null);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      console.error("[OverviewView]", e);
      setError(t("haze.errorLoad"));
    }
  }, [filters, t]);

  useEffect(() => {
    load().catch(console.error);
  }, [load, pathname]);

  useEffect(() => {
    const onUpdated = () => {
      void load().catch(console.error);
    };
    window.addEventListener("path:hazes-updated", onUpdated);
    return () => window.removeEventListener("path:hazes-updated", onUpdated);
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openCard = (id: string) => {
    router.push(`/haze/capture?haze=${id}`);
  };

  // H8: fullscreen efímero por card (R19) y ground individual (R19, §3.6).
  const [fullscreenCardId, setFullscreenCardId] = useState<string | null>(null);

  useEffect(() => {
    if (!fullscreenCardId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenCardId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenCardId]);
  const [hoveredHazeId, setHoveredHazeId] = useState<string | null>(null);
  const [hoveredTagId, setHoveredTagId] = useState<string | null>(null);
  const [isPressingCard, setIsPressingCard] = useState(false);
  const [touchHoveredId, setTouchHoveredId] = useState<string | null>(null);
  const [groundTarget, setGroundTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [sectionHeight, setSectionHeight] = useState(0);
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const [readyForViewKey, setReadyForViewKey] = useState<string | null>(null);
  const [shuffleNonce, setShuffleNonce] = useState(0);
  const [animatePositions, setAnimatePositions] = useState(false);
  const animateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dragPreviewDisplacements, setDragPreviewDisplacements] = useState<Record<
    string,
    { left: number; top: number; posX: number; posY: number }
  > | null>(null);

  const triggerPositionAnimation = useCallback(() => {
    setAnimatePositions(true);
    if (animateTimerRef.current) clearTimeout(animateTimerRef.current);
    animateTimerRef.current = setTimeout(() => {
      setAnimatePositions(false);
      animateTimerRef.current = null;
    }, 300);
  }, []);

  useEffect(() => {
    return () => {
      if (animateTimerRef.current) clearTimeout(animateTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hazes.length, desks.length]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const update = () => setSectionHeight(el.clientHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleHeightChange = useCallback((id: string, height: number) => {
    setCardHeights((prev) => {
      if (Math.abs((prev[id] ?? 0) - height) <= 2) return prev;
      return { ...prev, [id]: height };
    });
  }, []);

  const hasActiveFilters = useMemo(
    () =>
      filters.q.trim() !== "" ||
      filters.tagsSelected.length > 0 ||
      filters.tagsExcluded.length > 0 ||
      filters.untagged ||
      filters.dateFrom !== "" ||
      filters.dateTo !== "" ||
      filters.last24h ||
      filters.last7d,
    [filters]
  );

  const isTemporalMode = useMemo(
    () => hasActiveFilters || filters.sortBy !== "custom",
    [hasActiveFilters, filters.sortBy]
  );

  const sortedHazes = useMemo(() => {
    const copy = [...hazes];
    if (filters.sortBy === "custom" || filters.sortBy === "newest") {
      copy.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (filters.sortBy === "oldest") {
      copy.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else {
      const len = (h: Haze) => unescapeMarkdown(h.contentMdx).trim().length;
      copy.sort((a, b) => {
        const diff = filters.sortBy === "longest" ? len(b) - len(a) : len(a) - len(b);
        return diff !== 0
          ? diff
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return copy;
  }, [hazes, filters.sortBy]);

  const isDeskMode = containerWidth >= 640;
  const availableHeight = Math.max(240, sectionHeight - 36);

  const virtualPages = useMemo(() => {
    if (!isDeskMode || !isTemporalMode) return [sortedHazes.map((h) => h.id)];
    return paginateItemsIntoDesks(
      sortedHazes.map((h) => ({
        id: h.id,
        contentWeight: getHazeContentWeight(h),
        measuredHeight: cardHeights[h.id],
        tagIds: h.tags.map((tg) => tg.id),
      })),
      containerWidth,
      availableHeight,
      shuffleNonce
    );
  }, [isDeskMode, isTemporalMode, sortedHazes, cardHeights, containerWidth, availableHeight, shuffleNonce]);

  useEffect(() => {
    if (virtualPageIndex >= virtualPages.length) {
      setVirtualPageIndex(Math.max(0, virtualPages.length - 1));
    }
  }, [virtualPageIndex, virtualPages.length]);

  const visibleHazes = useMemo(() => {
    if (!isDeskMode) return sortedHazes;
    if (isTemporalMode) {
      const pageIds = new Set(virtualPages[virtualPageIndex] ?? []);
      return sortedHazes.filter((h) => pageIds.has(h.id));
    }
    const targetDesk = activeDeskId ?? desks[0]?.id;
    if (!targetDesk) return sortedHazes;
    return sortedHazes.filter((h) => h.deskId === targetDesk);
  }, [isDeskMode, isTemporalMode, sortedHazes, virtualPages, virtualPageIndex, activeDeskId, desks]);

  const visibleHazeIds = useMemo(() => new Set(visibleHazes.map((h) => h.id)), [visibleHazes]);

  // Keep tag-affinity inputs stable for the current desk view so unlinking or auto-tagging
  // a haze never teleports cards under the cursor; resets on desk switch, filter change, or Reordenar.
  const stableTagIdsRef = useRef<{ key: string; byId: Record<string, string[]> }>({
    key: "",
    byId: {},
  });

  const deskLayout = useMemo(() => {
    if (!isDeskMode) return null;
    const layoutKey = `${activeDeskId ?? ""}:${shuffleNonce}:${isTemporalMode ? "t" : "c"}`;
    if (stableTagIdsRef.current.key !== layoutKey) {
      stableTagIdsRef.current = { key: layoutKey, byId: {} };
    }
    const byId = stableTagIdsRef.current.byId;
    return computeDeskLayout(
      visibleHazes.map((h) => {
        if (!byId[h.id]) {
          byId[h.id] = h.tags.map((tg) => tg.id);
        }
        return {
          id: h.id,
          contentWeight: getHazeContentWeight(h),
          measuredHeight: cardHeights[h.id],
          tagIds: byId[h.id],
          ...(isTemporalMode
            ? {}
            : { posX: h.posX ?? null, posY: h.posY ?? null, posZ: h.posZ ?? 0 }),
        };
      }),
      containerWidth,
      shuffleNonce,
      availableHeight
    );
  }, [isDeskMode, isTemporalMode, activeDeskId, visibleHazes, cardHeights, containerWidth, shuffleNonce, availableHeight]);

  const maxDeskZ = useMemo(() => {
    if (!deskLayout) return 1;
    let maxZ = 1;
    for (const pos of Object.values(deskLayout.positions)) {
      if (pos.zIndex > maxZ) maxZ = pos.zIndex;
    }
    return maxZ;
  }, [deskLayout]);

  const deskViewKey = `${activeDeskId ?? ""}:${isTemporalMode ? `t-${virtualPageIndex}` : "c"}`;
  const deskLayoutReady = readyForViewKey === deskViewKey;

  useEffect(() => {
    if (!isDeskMode || deskLayoutReady) return;
    if (visibleHazes.length === 0 || visibleHazes.every((h) => cardHeights[h.id] !== undefined)) {
      const raf = requestAnimationFrame(() => setReadyForViewKey(deskViewKey));
      return () => cancelAnimationFrame(raf);
    }
  }, [isDeskMode, deskLayoutReady, deskViewKey, visibleHazes, cardHeights]);

  // Persist target desk for `+ Nuevo haze` in Capture (desks.md R10).
  useEffect(() => {
    try {
      let targetId: string | null = null;
      if (!isTemporalMode) {
        targetId = activeDeskId ?? desks[0]?.id ?? null;
      } else if (sortedHazes.length > 0 && desks.length > 0) {
        const counts = new Map<string, number>();
        for (const h of sortedHazes) {
          counts.set(h.deskId, (counts.get(h.deskId) ?? 0) + 1);
        }
        let bestCount = -1;
        for (const d of desks) {
          const c = counts.get(d.id) ?? 0;
          if (c > bestCount) {
            bestCount = c;
            targetId = d.id;
          }
        }
      } else {
        targetId = desks[0]?.id ?? null;
      }
      if (targetId) {
        sessionStorage.setItem(TARGET_DESK_KEY, targetId);
        // Check if target desk is already full on desktop
        const targetHazes = hazes.filter((h) => h.deskId === targetId);
        let overflow = false;
        if (isDeskMode && targetHazes.length > 0 && sectionHeight > 0) {
          const projected = computeDeskLayout(
            [
              ...targetHazes.map((h) => ({
                id: h.id,
                contentWeight: getHazeContentWeight(h),
                measuredHeight: cardHeights[h.id],
                tagIds: h.tags.map((tg) => tg.id),
                posX: h.posX ?? null,
                posY: h.posY ?? null,
                posZ: h.posZ ?? 0,
              })),
              { id: "__new__", contentWeight: 80 },
            ],
            containerWidth,
            shuffleNonce,
            availableHeight
          );
          if (projected.totalHeight > availableHeight) {
            overflow = true;
          }
        }
        sessionStorage.setItem(TARGET_DESK_OVERFLOW_KEY, overflow ? "1" : "0");
      }
    } catch {
      /* noop */
    }
  }, [
    isTemporalMode,
    activeDeskId,
    desks,
    sortedHazes,
    hazes,
    isDeskMode,
    sectionHeight,
    containerWidth,
    availableHeight,
    cardHeights,
    shuffleNonce,
  ]);

  const autoSplittingRef = useRef(false);

  // Auto-split overflowing unpositioned hazes across consecutive desks (desks.md R5, R9).
  useEffect(() => {
    if (
      !isDeskMode ||
      isTemporalMode ||
      sectionHeight <= 0 ||
      containerWidth < 640 ||
      availableHeight <= 120 ||
      desks.length === 0 ||
      hazes.length === 0 ||
      autoSplittingRef.current
    ) {
      return;
    }

    // Wait until every unpositioned haze has a measured height before
    // deciding to persist a split (estimated heights may overflow spuriously).
    const unpositionedHazes = hazes.filter((h) => h.posX == null || h.posY == null);
    if (unpositionedHazes.some((h) => cardHeights[h.id] == null)) {
      return;
    }

    const pendingSplits: {
      deskId: string;
      chunks: { name: string | null; hazeIds: string[] }[];
    }[] = [];

    for (const desk of desks) {
      const deskHazes = hazes
        .filter((h) => h.deskId === desk.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      if (deskHazes.length <= 1) continue;

      const chunks = partitionDeskOverflow(
        deskHazes.map((h) => ({
          id: h.id,
          contentWeight: getHazeContentWeight(h),
          measuredHeight: cardHeights[h.id],
          tagIds: h.tags.map((tg) => tg.id),
          posX: h.posX ?? null,
          posY: h.posY ?? null,
          posZ: h.posZ ?? 0,
        })),
        containerWidth,
        availableHeight,
        shuffleNonce
      );

      if (chunks.length > 0) {
        pendingSplits.push({
          deskId: desk.id,
          chunks: chunks.map((hazeIds, idx) => ({
            name: desk.name ? `${desk.name} (${idx + 2})` : null,
            hazeIds,
          })),
        });
      }
    }

    if (pendingSplits.length === 0) return;

    autoSplittingRef.current = true;
    void (async () => {
      try {
        for (const split of pendingSplits) {
          await api.splitHazeDeskOverflow(split.deskId, split.chunks);
        }
        await load();
      } catch (e) {
        console.error("[OverviewView] auto-split failed", e);
      } finally {
        autoSplittingRef.current = false;
      }
    })();
  }, [
    isDeskMode,
    isTemporalMode,
    sectionHeight,
    containerWidth,
    availableHeight,
    desks,
    hazes,
    cardHeights,
    shuffleNonce,
    load,
  ]);

  const handleDragHover = useCallback(
    (id: string, rawLeft: number, rawTop: number) => {
      if (isTemporalMode || !deskLayout) return;
      const selfPos = deskLayout.positions[id];
      const width = selfPos?.width ?? 280;
      const height = cardHeights[id] ?? 120;
      const otherCards = visibleHazes
        .filter((h) => h.id !== id)
        .flatMap((h) => {
          const p = deskLayout.positions[h.id];
          if (!p) return [];
          return [{ id: h.id, left: p.left, top: p.top, width: p.width, height: cardHeights[h.id] ?? 120 }];
        });
      const displaced = computeDisplacedNeighbors({
        dragRect: { left: rawLeft, top: rawTop, width, height },
        otherCards,
        containerWidth,
        availableHeight,
      });
      setDragPreviewDisplacements(Object.keys(displaced).length > 0 ? displaced : null);
    },
    [isTemporalMode, deskLayout, cardHeights, visibleHazes, containerWidth, availableHeight]
  );

  const collectUnpositionedCardUpdates = useCallback(
    (excludeIds: Set<string>): Record<string, { posX: number; posY: number }> => {
      if (isTemporalMode || !deskLayout) return {};
      const updates: Record<string, { posX: number; posY: number }> = {};
      for (const h of visibleHazes) {
        if (excludeIds.has(h.id)) continue;
        if (h.posX != null && h.posY != null) continue;
        const p = deskLayout.positions[h.id];
        if (!p) continue;
        const norm = toNormalizedDeskPos(
          p.left,
          p.top,
          p.width,
          cardHeights[h.id] ?? 120,
          containerWidth,
          availableHeight
        );
        updates[h.id] = { posX: norm.posX, posY: norm.posY };
      }
      return updates;
    },
    [isTemporalMode, deskLayout, visibleHazes, cardHeights, containerWidth, availableHeight]
  );

  const applyDeskPositionUpdates = useCallback(
    (updates: Record<string, { posX: number; posY: number; posZ?: number }>) => {
      setHazes((prev) =>
        prev.map((h) => {
          const u = updates[h.id];
          return u ? { ...h, posX: u.posX, posY: u.posY, posZ: u.posZ ?? h.posZ ?? 0 } : h;
        })
      );
      setDesks((prev) =>
        prev.map((d) => ({
          ...d,
          hazes: d.hazes?.map((item) => {
            const u = updates[item.id];
            return u
              ? { ...item, posX: u.posX, posY: u.posY, posZ: u.posZ ?? item.posZ ?? 0 }
              : item;
          }),
        }))
      );
    },
    []
  );

  const handleDragEnd = useCallback(
    (id: string, rawLeft: number, rawTop: number) => {
      setDragPreviewDisplacements(null);
      if (isTemporalMode || !deskLayout) return;
      const selfPos = deskLayout.positions[id];
      const width = selfPos?.width ?? 280;
      const estHeight = cardHeights[id] ?? 120;
      const baseOthers = visibleHazes
        .filter((h) => h.id !== id)
        .flatMap((h) => {
          const p = deskLayout.positions[h.id];
          if (!p) return [];
          return [{ id: h.id, left: p.left, top: p.top, width: p.width, height: cardHeights[h.id] ?? 120 }];
        });

      const displaced = computeDisplacedNeighbors({
        dragRect: { left: rawLeft, top: rawTop, width, height: estHeight },
        otherCards: baseOthers,
        containerWidth,
        availableHeight,
      });

      const effectiveOthers = baseOthers.map((o) => {
        const d = displaced[o.id];
        return d ? { left: d.left, top: d.top, width: o.width, height: o.height } : o;
      });

      const settled = resolveSmartSettlePosition({
        rawLeft,
        rawTop,
        width,
        estHeight,
        otherRects: effectiveOthers,
        containerWidth,
        availableHeight,
      });

      const nextZ = Math.max(0, ...visibleHazes.map((h) => h.posZ ?? 0)) + 1;

      // Freeze any remaining unpositioned cards at their current auto-layout
      // coordinates so removing the dragged card from Pass 2 doesn't reflow them.
      const excluded = new Set([id, ...Object.keys(displaced)]);
      const updates: Record<string, { posX: number; posY: number; posZ?: number }> = {
        ...collectUnpositionedCardUpdates(excluded),
        [id]: { posX: settled.posX, posY: settled.posY, posZ: nextZ },
      };
      for (const [neighborId, d] of Object.entries(displaced)) {
        updates[neighborId] = { posX: d.posX, posY: d.posY };
      }

      triggerPositionAnimation();
      applyDeskPositionUpdates(updates);
      void Promise.all(
        Object.entries(updates).map(([hazeId, data]) => api.updateHaze(hazeId, data))
      ).catch(console.error);
    },
    [
      isTemporalMode,
      deskLayout,
      cardHeights,
      visibleHazes,
      containerWidth,
      availableHeight,
      collectUnpositionedCardUpdates,
      applyDeskPositionUpdates,
      triggerPositionAnimation,
    ]
  );

  const freezeRemainingDeskCards = useCallback(
    async (removedIds: string[]) => {
      if (isTemporalMode || !isDeskMode || !deskLayout) return;
      const updates = collectUnpositionedCardUpdates(new Set(removedIds));
      const entries = Object.entries(updates);
      if (entries.length === 0) return;
      applyDeskPositionUpdates(updates);
      await Promise.all(entries.map(([hazeId, data]) => api.updateHaze(hazeId, data))).catch(
        console.error
      );
    },
    [isTemporalMode, isDeskMode, deskLayout, collectUnpositionedCardUpdates, applyDeskPositionUpdates]
  );

  const handleShuffle = useCallback(() => {
    triggerPositionAnimation();
    const targetDeskId = activeDeskId ?? desks[0]?.id;
    if (!isTemporalMode && targetDeskId) {
      const hasManual = visibleHazes.some((h) => h.posX != null || h.posY != null);
      if (hasManual) {
        setHazes((prev) =>
          prev.map((h) =>
            h.deskId === targetDeskId ? { ...h, posX: null, posY: null, posZ: 0 } : h
          )
        );
        setDesks((prev) =>
          prev.map((d) =>
            d.id === targetDeskId
              ? {
                  ...d,
                  hazes: d.hazes?.map((item) => ({
                    ...item,
                    posX: null,
                    posY: null,
                    posZ: 0,
                  })),
                }
              : d
          )
        );
        void api.resetHazeDeskLayout(targetDeskId).catch(console.error);
        return;
      }
    }
    setShuffleNonce((n) => n + 1);
  }, [activeDeskId, desks, isTemporalMode, visibleHazes, triggerPositionAnimation]);

  const handleSelectDesk = useCallback(
    (nextDeskId: string) => {
      const eph = ephemeralDeskIdRef.current;
      if (eph && eph !== nextDeskId) {
        ephemeralDeskIdRef.current = null;
        const ephDesk = desks.find((d) => d.id === eph);
        if (ephDesk && ephDesk.hazeCount === 0 && desks.length > 1) {
          void api.deleteHazeDesk(eph).then(() => load());
        }
      }
      setActiveDeskId(nextDeskId);
    },
    [desks, load]
  );

  // Keyboard navigation between desks (ArrowLeft / ArrowRight or Alt+1 / Alt+2) on /haze
  useEffect(() => {
    if (!isDeskMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pathname !== "/haze") return;
      if (groundTarget || deleteTarget || groundDeskTarget || groupConfirmOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest("input, textarea, select, [contenteditable]")) return;
      const isPrev =
        (!e.altKey && !e.ctrlKey && !e.metaKey && e.key === "ArrowLeft") ||
        (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "Digit1");
      const isNext =
        (!e.altKey && !e.ctrlKey && !e.metaKey && e.key === "ArrowRight") ||
        (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "Digit2");
      if (!isPrev && !isNext) return;

      if (isTemporalMode) {
        if (virtualPages.length <= 1) return;
        e.preventDefault();
        setVirtualPageIndex((prev) =>
          isPrev
            ? Math.max(0, prev - 1)
            : Math.min(virtualPages.length - 1, prev + 1)
        );
      } else if (desks.length > 1) {
        e.preventDefault();
        const curIdx = Math.max(
          0,
          desks.findIndex((d) => d.id === activeDeskId)
        );
        const nextIdx = isPrev
          ? Math.max(0, curIdx - 1)
          : Math.min(desks.length - 1, curIdx + 1);
        if (nextIdx !== curIdx) {
          handleSelectDesk(desks[nextIdx].id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isDeskMode,
    pathname,
    groundTarget,
    deleteTarget,
    groundDeskTarget,
    groupConfirmOpen,
    isTemporalMode,
    virtualPages.length,
    desks,
    activeDeskId,
    handleSelectDesk,
  ]);

  const resolveDestinationDesk = useCallback(
    async (targetDeskId: string, movingHazes: Haze[]): Promise<string> => {
      if (!isDeskMode || sectionHeight <= 0) return targetDeskId;
      const existingOnTarget = hazes.filter(
        (h) => h.deskId === targetDeskId && !movingHazes.some((m) => m.id === h.id)
      );
      if (existingOnTarget.length === 0) return targetDeskId;

      const combined = [...existingOnTarget, ...movingHazes];
      const projected = computeDeskLayout(
        combined.map((h) => ({
          id: h.id,
          contentWeight: getHazeContentWeight(h),
          measuredHeight: cardHeights[h.id],
          tagIds: h.tags.map((tg) => tg.id),
          posX: h.posX ?? null,
          posY: h.posY ?? null,
          posZ: h.posZ ?? 0,
        })),
        containerWidth,
        shuffleNonce,
        availableHeight
      );
      if (projected.totalHeight > availableHeight) {
        const created = await api.createHazeDesk();
        return created.id;
      }
      return targetDeskId;
    },
    [isDeskMode, sectionHeight, hazes, cardHeights, containerWidth, shuffleNonce, availableHeight]
  );

  const handleMoveHazesToDesk = useCallback(
    async (hazeIds: string[], targetDeskId: string) => {
      setError(null);
      try {
        const moving = hazes.filter((h) => hazeIds.includes(h.id));
        const finalDeskId = await resolveDestinationDesk(targetDeskId, moving);
        await freezeRemainingDeskCards(hazeIds);
        await api.moveHazesToDesk(hazeIds, finalDeskId);
        if (ephemeralDeskIdRef.current === finalDeskId) {
          ephemeralDeskIdRef.current = null;
        }
        await load();
      } catch (e) {
        console.error("[OverviewView]", e);
        setError(t("haze.errorLoad"));
      }
    },
    [hazes, resolveDestinationDesk, freezeRemainingDeskCards, load, t]
  );

  const handleCreateDesk = useCallback(async () => {
    setError(null);
    try {
      const created = await api.createHazeDesk();
      ephemeralDeskIdRef.current = created.id;
      setActiveDeskId(created.id);
      await load();
    } catch (e) {
      console.error("[OverviewView]", e);
      setError(t("haze.errorLoad"));
    }
  }, [load, t]);

  const handleRenameDesk = useCallback(
    async (deskId: string, name: string | null) => {
      try {
        await api.renameHazeDesk(deskId, name);
        await load();
      } catch (e) {
        console.error("[OverviewView]", e);
        setError(t("haze.errorLoad"));
      }
    },
    [load, t]
  );

  const handleMergeDesks = useCallback(
    async (sourceDeskIds: string[], targetDeskId: string) => {
      try {
        await api.mergeHazeDesks(sourceDeskIds, targetDeskId);
        setActiveDeskId(targetDeskId);
        await load();
      } catch (e) {
        console.error("[OverviewView]", e);
        setError(t("haze.errorMerge"));
      }
    },
    [load, t]
  );

  const handleGroupByTags = useCallback(async () => {
    try {
      await api.groupHazeDesksByTags();
      ephemeralDeskIdRef.current = null;
      await load();
    } catch (e) {
      console.error("[OverviewView]", e);
      setError(t("haze.errorLoad"));
    }
  }, [load, t]);

  const selectedHazes = useMemo(
    () => selected.map((id) => hazes.find((h) => h.id === id)).filter(Boolean) as Haze[],
    [selected, hazes]
  );

  const orTags = useMemo(() => {
    const set = new Set<string>();
    selectedHazes.forEach((h) => h.tags.forEach((t) => set.add(t.id)));
    return [...set];
  }, [selectedHazes]);

  const desksForSwitcher = useMemo(() => {
    if (hazes.length === 0) return desks;
    const byId = new Map(hazes.map((h) => [h.id, h]));
    return desks.map((d) => ({
      ...d,
      hazes: (d.hazes ?? []).map((item) => {
        const full = byId.get(item.id);
        if (!full) return item;
        return {
          ...item,
          contentWeight: getHazeContentWeight(full),
          tagIds: full.tags.map((tg) => tg.id),
          posX: full.posX ?? null,
          posY: full.posY ?? null,
          posZ: full.posZ ?? 0,
        };
      }),
    }));
  }, [desks, hazes]);

  return (
    <>
      {/* Barra única: Filtros + Dock centrado de escritorios + Ordenación */}
      <FiltersBar
        filters={filters}
        onChange={setFilters}
        onShuffle={handleShuffle}
        onReorganizeAll={
          isDeskMode
            ? () => {
                if (desks.length > 1) {
                  setGroupConfirmOpen(true);
                } else {
                  void handleGroupByTags();
                }
              }
            : undefined
        }
        onHoverTagChange={setHoveredTagId}
        resultsCount={sortedHazes.length}
        centerSlot={
          isDeskMode ? (
            <DeskSwitcher
              desks={desksForSwitcher}
              activeDeskId={activeDeskId}
              onSelectDesk={handleSelectDesk}
              onCreateDesk={() => void handleCreateDesk()}
              onRenameDesk={handleRenameDesk}
              onMergeDesks={handleMergeDesks}
              onGroundDesk={(deskId) => setGroundDeskTarget(deskId)}
              isTemporalMode={isTemporalMode}
              hasActiveFilters={hasActiveFilters}
              matchingHazeIds={hasActiveFilters ? new Set(sortedHazes.map((h) => h.id)) : undefined}
              onJumpToDeskFromFiltered={(deskId) => {
                setFilters(DEFAULT_FILTERS);
                handleSelectDesk(deskId);
              }}
              virtualPageCount={virtualPages.length}
              virtualPageIndex={virtualPageIndex}
              onSelectVirtualPage={setVirtualPageIndex}
              onRestoreCustomDesks={() => setFilters(DEFAULT_FILTERS)}
              draggingHazeId={draggingHazeId}
              shuffleNonce={shuffleNonce}
              containerWidth={containerWidth || 1200}
              availableHeight={availableHeight}
              activeDeskPositions={!isTemporalMode ? deskLayout?.positions : undefined}
              cardHeights={cardHeights}
            />
          ) : undefined
        }
        rightSlot={
          <AutoTagActivityToggleButton
            open={aiInspectorOpen}
            onToggle={() => setAiInspectorOpen((v) => !v)}
          />
        }
      />

      {/* Batch bar (R23) */}
      {selected.length > 0 && (
        <BatchBar
          selectedHazes={selectedHazes}
          orTags={orTags}
          desks={isDeskMode ? desks : []}
          visibleHazeIds={isDeskMode ? visibleHazeIds : undefined}
          onClearSelection={() => setSelected([])}
          onOpenTagPicker={() => {
            const btn = document.querySelector('button[data-filter-tags="true"]');
            if (btn instanceof HTMLButtonElement) btn.click();
          }}
          onMoveToDesk={
            isDeskMode
              ? async (targetDeskId) => {
                  await handleMoveHazesToDesk(
                    selectedHazes.map((h) => h.id),
                    targetDeskId
                  );
                  setSelected([]);
                }
              : undefined
          }
          onAfterMutate={load}
        />
      )}

      {/* Grid (R18) */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        <AutoTagActivityPanel
          open={aiInspectorOpen}
          onClose={() => setAiInspectorOpen(false)}
        />
        <section
          ref={sectionRef}
          className={`flex-1 px-3 pb-4 md:px-4 ${
            isDeskMode ? "overflow-hidden pt-5" : "overflow-y-auto pt-0"
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTouchHoveredId(null);
          }}
        >
        {error && <AlertBanner className="mb-3">{error}</AlertBanner>}
        {visibleHazes.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <EmptyState>{t("haze.empty")}</EmptyState>
          </div>
        ) : (
          <div
            ref={gridRef}
            style={deskLayout ? { height: `${deskLayout.totalHeight}px` } : undefined}
            className={`${
              deskLayout
                ? `relative isolate z-0 w-full select-none transition-opacity duration-200 ease-out motion-reduce:transition-none ${
                    deskLayoutReady ? "opacity-100" : "opacity-0"
                  }`
                : "content-enter flex flex-col gap-3 pt-2.5"
            }`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setTouchHoveredId(null);
            }}
          >
            {visibleHazes.map((h) => {
              const dimmed = isPressingCard
                ? false
                : hoveredTagId !== null
                  ? !h.tags.some((tg) => tg.id === hoveredTagId)
                  : hoveredHazeId !== null &&
                    hoveredHazeId !== h.id &&
                    !selected.includes(h.id) &&
                    fullscreenCardId !== h.id;
              const basePos = deskLayout?.positions[h.id];
              const previewShift = dragPreviewDisplacements?.[h.id];
              const cardDeskPos =
                basePos && previewShift
                  ? { ...basePos, left: previewShift.left, top: previewShift.top }
                  : basePos;
              return (
                <HazeCard
                  key={h.id}
                  haze={h}
                  selected={selected.includes(h.id)}
                  hasSelection={selected.length > 0}
                  touchHovered={touchHoveredId === h.id}
                  dimmed={dimmed}
                  fullscreen={fullscreenCardId === h.id}
                  animatePositionTransition={deskLayoutReady && (draggingHazeId !== null || animatePositions)}
                  deskPosition={cardDeskPos}
                  maxDeskZ={deskLayout ? maxDeskZ : undefined}
                  shuffleNonce={shuffleNonce}
                  onHeightChange={handleHeightChange}
                  onHoverChange={(hovering) =>
                    setHoveredHazeId((prev) => (hovering ? h.id : prev === h.id ? null : prev))
                  }
                  onPressChange={setIsPressingCard}
                  onDragHover={!isTemporalMode ? handleDragHover : undefined}
                  onDragEnd={!isTemporalMode ? handleDragEnd : undefined}
                  onDeskDragStateChange={
                    isDeskMode
                      ? (dragId) => {
                          setDraggingHazeId(dragId);
                          if (dragId === null) setDragPreviewDisplacements(null);
                        }
                      : undefined
                  }
                  onDropToDesk={
                    isDeskMode
                      ? (id, deskId) => {
                          void handleMoveHazesToDesk([id], deskId);
                        }
                      : undefined
                  }
                  onToggleSelect={toggleSelect}
                  onTouchHover={() => setTouchHoveredId(h.id)}
                  onOpen={openCard}
                  onGround={(id) => setGroundTarget(id)}
                  onDelete={(id) => setDeleteTarget(id)}
                  onUpdateTags={(hazeId, tagIds) => {
                    void api
                      .updateHaze(hazeId, { tagIds })
                      .then((res) => {
                        setHazes((prev) =>
                          prev.map((item) =>
                            item.id === hazeId ? { ...item, tags: res.tags } : item
                          )
                        );
                      })
                      .catch(() => {});
                  }}
                  onUnlinkTag={(hazeId, tagId) => {
                    void api
                      .unlinkHazeTag(hazeId, tagId)
                      .then((res) => {
                        setHazes((prev) =>
                          prev.map((item) =>
                            item.id === hazeId ? { ...item, tags: res.tags } : item
                          )
                        );
                      })
                      .catch(() => {});
                  }}
                  onToggleFullscreen={(id) => setFullscreenCardId((prev) => (prev === id ? null : id))}
                />
              );
            })}
          </div>
        )}
        </section>
      </div>

      {/* H8: ground individual desde card (R19, §3.6) */}
      {groundTarget && (
        <ProjectPicker
          onClose={() => setGroundTarget(null)}
          onConfirm={async (target) => {
            const id = groundTarget;
            setGroundTarget(null);
            setError(null);
            try {
              await freezeRemainingDeskCards([id]);
              await api.groundHaze(id, target);
              if (fullscreenCardId === id) setFullscreenCardId(null);
              setSelected((prev) => prev.filter((x) => x !== id));
              await load();
            } catch (e) {
              console.error("[OverviewView]", e);
              setError(t("haze.errorGroundOne"));
            }
          }}
        />
      )}

      {groundDeskTarget && (
        <ProjectPicker
          title={t("haze.desks.ground")}
          onClose={() => setGroundDeskTarget(null)}
          onConfirm={async (target) => {
            const deskId = groundDeskTarget;
            setGroundDeskTarget(null);
            setError(null);
            const deskHazeIds = hazes.filter((h) => h.deskId === deskId).map((h) => h.id);
            if (deskHazeIds.length === 0) return;
            try {
              await api.groundHazes(deskHazeIds, target);
              setSelected((prev) => prev.filter((id) => !deskHazeIds.includes(id)));
              await load();
            } catch (e) {
              console.error("[OverviewView]", e);
              setError(t("haze.errorGround"));
            }
          }}
        />
      )}

      {groupConfirmOpen && (
        <ConfirmDialog
          title={t("haze.desks.reorderAll")}
          body={t("haze.desks.reorderAllConfirm")}
          confirmLabel={t("haze.desks.reorderAll")}
          onCancel={() => setGroupConfirmOpen(false)}
          onConfirm={() => {
            setGroupConfirmOpen(false);
            void handleGroupByTags();
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t("haze.deleteConfirmTitle")}
          body={t("haze.deleteConfirmBody")}
          confirmLabel={t("haze.confirm")}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            const id = deleteTarget;
            setDeleteTarget(null);
            setError(null);
            void (async () => {
              try {
                await freezeRemainingDeskCards([id]);
                await api.deleteHaze(id);
                if (fullscreenCardId === id) setFullscreenCardId(null);
                setSelected((prev) => prev.filter((x) => x !== id));
                await load();
              } catch (e) {
                console.error("[OverviewView]", e);
                setError(t("haze.errorDelete"));
              }
            })();
          }}
        />
      )}
    </>
  );
}
