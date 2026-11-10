"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type Haze, type HazeTag } from "@/lib/api";
import Fuse from "fuse.js";
import BatchBar from "./BatchBar";

/**
 * Haze Overview — grid + filtros + batch (haze-view.md §5, §6).
 * - Grid responsive: 1/2/3-4 cols. `min-h-[200px]` + line-clamp.
 * - Filtros: texto (fuzzy), tags (tri-state), fecha (quickfilters + rango).
 * - Selección persiste al cambiar filtros (R21).
 * - Scroll y filtros se conservan al volver (R22) — vía sessionStorage.
 */

const FILTERS_KEY = "haze.overview.filters";
const SELECTION_KEY = "haze.overview.selection";

type Filters = {
  q: string;
  tagsSelected: string[];
  tagsExcluded: string[];
  dateFrom: string;
  dateTo: string;
  last24h: boolean;
  last7d: boolean;
};

const DEFAULT_FILTERS: Filters = {
  q: "",
  tagsSelected: [],
  tagsExcluded: [],
  dateFrom: "",
  dateTo: "",
  last24h: false,
  last7d: false,
};

function readFilters(): Filters {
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
  const [tags, setTags] = useState<HazeTag[]>([]);
  const [filters, setFilters] = useState<Filters>(readFilters);
  const [selected, setSelected] = useState<string[]>(readSelection);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState("");

  // Fuzzy sobre tags (mismo mecanismo que TagPicker: Fuse, umbral 0.6).
  const filteredTags = useMemo(() => {
    const q = tagQuery.trim();
    if (!q) return tags;
    const fuse = new Fuse(tags, { keys: ["name"], threshold: 0.6, ignoreLocation: true });
    return fuse.search(q).map((m) => m.item);
  }, [tags, tagQuery]);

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

    const dateFrom = filters.last24h ? new Date(Date.now() - 24 * 3600 * 1000).toISOString() : filters.dateFrom;
    const dateTo = filters.last7d ? new Date().toISOString() : filters.dateTo;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;

    const list = await api.getHazes(params);
    setHazes(list);
  }, [filters]);

  useEffect(() => {
    api.getTags().then(setTags).catch(console.error);
  }, []);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const cycleTag = (tagId: string) => {
    setFilters((f) => {
      const sel = new Set(f.tagsSelected);
      const exc = new Set(f.tagsExcluded);
      if (sel.has(tagId)) {
        sel.delete(tagId);
        exc.add(tagId);
      } else if (exc.has(tagId)) {
        exc.delete(tagId);
      } else {
        sel.add(tagId);
      }
      return { ...f, tagsSelected: [...sel], tagsExcluded: [...exc] };
    });
  };

  const openCard = (id: string) => {
    router.push(`/haze?haze=${id}`);
  };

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
        <button
          className="flex items-center gap-2 text-sm font-semibold text-neutral-800 hover:text-neutral-900 dark:text-neutral-200 dark:hover:text-white"
          onClick={() => router.push("/haze")}
        >
          <span className="text-lg">◐</span>
          <span>Haze Overview</span>
        </button>
        <span className="text-xs text-neutral-500">{hazes.length} hazes</span>
      </header>

      {/* Topbar sticky de filtros (R20) */}
      <div className="sticky top-0 z-10 border-b border-neutral-200 bg-white px-4 py-2 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            placeholder="Buscar en contenido…"
            className="w-48 rounded-md border border-neutral-300 bg-white px-3 py-1 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            aria-label="Filtro de texto"
          />

          {/* Tags tri-state */}
          <div className="relative">
            <button
              className="flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
              onClick={() => setTagsOpen((v) => !v)}
              aria-expanded={tagsOpen}
            >
              🏷 tags
              {filters.tagsSelected.length > 0 && <span className="text-green-600">({filters.tagsSelected.length})</span>}
              {filters.tagsExcluded.length > 0 && <span className="text-red-600">(-{filters.tagsExcluded.length})</span>}
            </button>
            {tagsOpen && (
              <div className="absolute top-full z-20 mt-1 w-56 rounded-md border border-neutral-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900">
                <input
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  placeholder="Filtrar tags…"
                  className="w-full border-b border-neutral-200 bg-transparent px-3 py-2 text-xs outline-none dark:border-neutral-700 dark:text-neutral-100"
                />
                <ul className="max-h-48 overflow-y-auto py-1 text-xs">
                  {filteredTags.map((t) => {
                      const state = filters.tagsSelected.includes(t.id)
                        ? "selected"
                        : filters.tagsExcluded.includes(t.id)
                        ? "excluded"
                        : "none";
                      return (
                        <li key={t.id}>
                          <button
                            className={`flex w-full items-center justify-between px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                              state === "selected" ? "text-green-600" : state === "excluded" ? "text-red-600 line-through" : ""
                            }`}
                            onClick={() => cycleTag(t.id)}
                          >
                            <span>{t.name}</span>
                            <span>{state === "selected" ? "✓" : state === "excluded" ? "✕" : ""}</span>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </div>
            )}
          </div>

          {/* Fecha: quickfilters + rango */}
          <div className="flex items-center gap-2">
            <button
              className={`rounded-md px-2 py-1 text-xs ${
                filters.last24h
                  ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  : "border border-neutral-300 dark:border-neutral-700 dark:text-neutral-200"
              }`}
              onClick={() => setFilters((f) => ({ ...f, last24h: !f.last24h, last7d: false, dateFrom: "", dateTo: "" }))}
            >
              Last 24h
            </button>
            <button
              className={`rounded-md px-2 py-1 text-xs ${
                filters.last7d
                  ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  : "border border-neutral-300 dark:border-neutral-700 dark:text-neutral-200"
              }`}
              onClick={() => setFilters((f) => ({ ...f, last7d: !f.last7d, last24h: false, dateFrom: "", dateTo: "" }))}
            >
              Last 7 days
            </button>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value, last24h: false, last7d: false }))}
              className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800"
              aria-label="Desde"
            />
            <span className="text-xs text-neutral-400">→</span>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value, last24h: false, last7d: false }))}
              className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-800"
              aria-label="Hasta"
            />
          </div>
        </div>
      </div>

      {/* Batch bar (R23) */}
      {selected.length > 0 && (
        <BatchBar
          selectedHazes={selectedHazes}
          orTags={orTags}
          onClearSelection={() => setSelected([])}
        />
      )}

      {/* Grid (R18) */}
      <section className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {hazes.map((h) => {
            const isSel = selected.includes(h.id);
            return (
              <div
                key={h.id}
                data-haze-id={h.id}
                className={`group flex min-h-[200px] flex-col rounded-lg border bg-white p-4 dark:bg-neutral-950 ${
                  isSel
                    ? "border-neutral-900 ring-1 ring-neutral-900 dark:border-white dark:ring-white"
                    : "border-neutral-200 dark:border-neutral-800"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <input
                    type="checkbox"
                    checked={isSel}
                    onChange={() => toggleSelect(h.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1 h-4 w-4 cursor-pointer"
                    aria-label={`Seleccionar haze ${h.id}`}
                  />
                  <div className="flex flex-wrap gap-1">
                    {h.tags.slice(0, 4).map((t) => (
                      <span
                        key={t.id}
                        className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                      >
                        {t.name}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  className="mt-3 flex-1 text-left"
                  onClick={() => openCard(h.id)}
                  aria-label={`Abrir haze ${h.id}`}
                >
                  <p className="line-clamp-6 whitespace-pre-wrap break-words text-sm text-neutral-800 dark:text-neutral-200">
                    {h.contentMdx || "(vacío)"}
                  </p>
                </button>
                <span className="mt-2 text-[10px] text-neutral-400">
                  {new Date(h.createdAt).toLocaleDateString()}
                </span>
              </div>
            );
          })}
          {hazes.length === 0 && (
            <div className="col-span-full flex items-center justify-center py-12 text-neutral-500">
              Sin hazes (o filtros sin resultados).
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
