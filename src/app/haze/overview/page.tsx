"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type Haze } from "@/lib/api";
import FiltersBar, { type OverviewFilters } from "./FiltersBar";
import AppSwitcher from "@/components/AppSwitcher";
import HazeCard from "../HazeCard";
import BatchBar from "./BatchBar";
import ProjectPicker from "../ProjectPicker";

/**
 * Haze Overview — grid + filtros + batch (haze-view.md §5, §6).
 * - Grid responsive: 1/2/3-4 cols. Cards via HazeCard.
 * - Filtros via FiltersBar (texto fuzzy, tags tri-state, fecha).
 * - Selección persiste al cambiar filtros (R21).
 * - Scroll y filtros se conservan al volver (R22) — vía sessionStorage.
 */

const FILTERS_KEY = "haze.overview.filters";
const SELECTION_KEY = "haze.overview.selection";

const DEFAULT_FILTERS: OverviewFilters = {
  q: "",
  tagsSelected: [],
  tagsExcluded: [],
  dateFrom: "",
  dateTo: "",
  last24h: false,
  last7d: false,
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

export default function HazeOverview() {
  const router = useRouter();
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

  const load = useCallback(async () => {
    const params: any = {};
    if (filters.q.trim()) params.q = filters.q.trim();
    if (filters.tagsSelected.length) params.tagsSelected = [...filters.tagsSelected];
    if (filters.tagsExcluded.length) params.tagsExcluded = [...filters.tagsExcluded];

    const dateFrom = filters.last24h
      ? new Date(Date.now() - 24 * 3600 * 1000).toISOString()
      : filters.last7d
        ? new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
        : filters.dateFrom;
    const dateTo = filters.last24h || filters.last7d ? new Date().toISOString() : filters.dateTo;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;

    const list = await api.getHazes(params);
    setHazes(list);
  }, [filters]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openCard = (id: string) => {
    router.push(`/haze?haze=${id}`);
  };

  // H8: fullscreen efímero por card (R19) y ground individual (R19, §3.6).
  const [fullscreenCardId, setFullscreenCardId] = useState<string | null>(null);
  const [groundTarget, setGroundTarget] = useState<string | null>(null);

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
    <main className="flex h-screen flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
        <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        <span className="text-xs text-neutral-500">{hazes.length} hazes</span>
      </header>

      {/* Filtros (R20) */}
      <FiltersBar filters={filters} onChange={setFilters} />

      {/* Batch bar (R23) */}
      {selected.length > 0 && (
        <BatchBar
          selectedHazes={selectedHazes}
          orTags={orTags}
          onClearSelection={() => setSelected([])}
          onOpenTagPicker={() => {
            const btn = document.querySelector('button[aria-label="Filtro de tags"]');
            if (btn instanceof HTMLButtonElement) btn.click();
          }}
        />
      )}

      {/* Grid (R18) */}
      <section className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {hazes.map((h) => (
            <HazeCard
              key={h.id}
              haze={h}
              selected={selected.includes(h.id)}
              onToggleSelect={toggleSelect}
              onOpen={openCard}
              onGround={(id) => setGroundTarget(id)}
              fullscreen={fullscreenCardId === h.id}
              onToggleFullscreen={(id) => setFullscreenCardId((prev) => (prev === id ? null : id))}
            />
          ))}
          {hazes.length === 0 && (
            <div className="col-span-full flex items-center justify-center py-12 text-neutral-500">
              Sin hazes (o filtros sin resultados).
            </div>
          )}
        </div>
      </section>

      {/* H8: ground individual desde card (R19, §3.6) */}
      {groundTarget && (
        <ProjectPicker
          onClose={() => setGroundTarget(null)}
          onConfirm={async (target) => {
            const id = groundTarget;
            setGroundTarget(null);
            try {
              await api.groundHaze(id, target);
              if (fullscreenCardId === id) setFullscreenCardId(null);
              setSelected((prev) => prev.filter((x) => x !== id));
              await load();
            } catch (e) {
              console.error(e);
            }
          }}
        />
      )}
    </main>
  );
}
