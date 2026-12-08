"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, type Haze } from "@/lib/api";
import FiltersBar, { type OverviewFilters } from "./FiltersBar";
import HazeCard, { getHazeContentWeight } from "../HazeCard";
import BatchBar from "./BatchBar";
import ProjectPicker from "../ProjectPicker";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useI18n } from "@/lib/i18n";
import { AlertBanner, EmptyState } from "@/components/ui/EmptyState";
import { unescapeMarkdown } from "@/lib/hazeLinkPreview";
import { computeDeskLayout } from "./deskLayout";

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

const DEFAULT_FILTERS: OverviewFilters = {
  q: "",
  tagsSelected: [],
  tagsExcluded: [],
  untagged: false,
  dateFrom: "",
  dateTo: "",
  last24h: false,
  last7d: false,
  sortBy: "newest",
};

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
  const [filters, setFilters] = useState<OverviewFilters>(readFilters);
  const [selected, setSelected] = useState<string[]>(readSelection);

  // Persistir filtros y selección.
  useEffect(() => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
  }, [filters]);
  useEffect(() => {
    sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selected));
  }, [selected]);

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
      const list = await api.getHazes(params);
      if (seq !== loadSeqRef.current) return;
      hazesCache.clear();
      list.forEach((h) => hazesCache.set(h.id, h));
      setHazes(list);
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

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openCard = (id: string) => {
    router.push(`/haze/capture?haze=${id}`);
  };

  // H8: fullscreen efímero por card (R19) y ground individual (R19, §3.6).
  const [fullscreenCardId, setFullscreenCardId] = useState<string | null>(null);
  const [touchHoveredId, setTouchHoveredId] = useState<string | null>(null);
  const [groundTarget, setGroundTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const [shuffleNonce, setShuffleNonce] = useState(0);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hazes.length]);

  const handleHeightChange = useCallback((id: string, height: number) => {
    setCardHeights((prev) => {
      if (Math.abs((prev[id] ?? 0) - height) <= 2) return prev;
      return { ...prev, [id]: height };
    });
  }, []);

  const sortedHazes = useMemo(() => {
    const copy = [...hazes];
    if (filters.sortBy === "newest") {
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

  const deskLayout = useMemo(() => {
    if (!isDeskMode) return null;
    return computeDeskLayout(
      sortedHazes.map((h) => ({
        id: h.id,
        contentWeight: getHazeContentWeight(h),
        measuredHeight: cardHeights[h.id],
      })),
      containerWidth,
      shuffleNonce
    );
  }, [isDeskMode, sortedHazes, cardHeights, containerWidth, shuffleNonce]);

  const selectedHazes = useMemo(
    () => selected.map((id) => hazes.find((h) => h.id === id)).filter(Boolean) as Haze[],
    [selected, hazes]
  );

  const orTags = useMemo(() => {
    const set = new Set<string>();
    selectedHazes.forEach((h) => h.tags.forEach((t) => set.add(t.id)));
    return [...set];
  }, [selectedHazes]);

  return (
    <>
      {/* Filtros (R20) */}
      <FiltersBar
        filters={filters}
        onChange={setFilters}
        onShuffle={() => setShuffleNonce((n) => n + 1)}
      />

      {/* Batch bar (R23) */}
      {selected.length > 0 && (
        <BatchBar
          selectedHazes={selectedHazes}
          orTags={orTags}
          onClearSelection={() => setSelected([])}
          onOpenTagPicker={() => {
            const btn = document.querySelector('button[data-filter-tags="true"]');
            if (btn instanceof HTMLButtonElement) btn.click();
          }}
        />
      )}

      {/* Grid (R18) */}
      <section
        className="flex-1 overflow-y-auto px-3 pb-4 pt-0 md:px-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) setTouchHoveredId(null);
        }}
      >
        {error && <AlertBanner className="mb-3">{error}</AlertBanner>}
        {hazes.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <EmptyState>{t("haze.empty")}</EmptyState>
          </div>
        ) : (
          <div
            ref={gridRef}
            style={deskLayout ? { height: `${deskLayout.totalHeight}px` } : undefined}
            className={
              deskLayout
                ? "content-enter relative w-full"
                : "content-enter flex flex-col gap-3 pt-2.5"
            }
            onClick={(e) => {
              if (e.target === e.currentTarget) setTouchHoveredId(null);
            }}
          >
            {sortedHazes.map((h) => (
              <HazeCard
                key={h.id}
                haze={h}
                selected={selected.includes(h.id)}
                hasSelection={selected.length > 0}
                touchHovered={touchHoveredId === h.id}
                deskPosition={deskLayout?.positions[h.id]}
                shuffleNonce={shuffleNonce}
                onHeightChange={handleHeightChange}
                onToggleSelect={toggleSelect}
                onTouchHover={() => setTouchHoveredId(h.id)}
                onOpen={openCard}
                onGround={(id) => setGroundTarget(id)}
                onDelete={(id) => setDeleteTarget(id)}
                fullscreen={fullscreenCardId === h.id}
                onToggleFullscreen={(id) => setFullscreenCardId((prev) => (prev === id ? null : id))}
              />
            ))}
          </div>
        )}
      </section>

      {/* H8: ground individual desde card (R19, §3.6) */}
      {groundTarget && (
        <ProjectPicker
          onClose={() => setGroundTarget(null)}
          onConfirm={async (target) => {
            const id = groundTarget;
            setGroundTarget(null);
            setError(null);
            try {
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
            api
              .deleteHaze(id)
              .then(() => {
                if (fullscreenCardId === id) setFullscreenCardId(null);
                setSelected((prev) => prev.filter((x) => x !== id));
                return load();
              })
              .catch((e) => {
                console.error("[OverviewView]", e);
                setError(t("haze.errorDelete"));
              });
          }}
        />
      )}
    </>
  );
}
