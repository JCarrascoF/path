"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Fuse from "fuse.js";

/**
 * FiltersBar — topbar sticky de Overview (haze-view.md §R20).
 * - Texto: fuzzy sobre contentMdx (umbral 0.6) — se resuelve en el API.
 * - Tags: picker fuzzy sin creación, tri-state (non-selected → selected → excluded, AND/OR).
 * - Fecha: quickfilters Last 24h / Last 7d (toggles) + rango de fechas. Los toggles
 *   se desactivan al elegir rango.
 */
export type OverviewFilters = {
  q: string;
  tagsSelected: string[];
  tagsExcluded: string[];
  dateFrom: string;
  dateTo: string;
  last24h: boolean;
  last7d: boolean;
};

type Props = {
  filters: OverviewFilters;
  onChange: (f: OverviewFilters) => void;
};

const FUZZY_THRESHOLD = 0.6;

export default function FiltersBar({ filters, onChange }: Props) {
  const [tags, setTags] = useState<{ id: string; name: string }[]>([]);
  const [tagQuery, setTagQuery] = useState("");
  const [tagOpen, setTagOpen] = useState(false);

  useEffect(() => {
    api.getTags().then(setTags).catch(console.error);
  }, []);

  const cycleTag = (id: string) => {
    if (filters.tagsSelected.includes(id)) {
      onChange({ ...filters, tagsSelected: filters.tagsSelected.filter((x) => x !== id), tagsExcluded: [...filters.tagsExcluded, id] });
    } else if (filters.tagsExcluded.includes(id)) {
      onChange({ ...filters, tagsExcluded: filters.tagsExcluded.filter((x) => x !== id), tagsSelected: [...filters.tagsSelected, id] });
    } else {
      onChange({ ...filters, tagsSelected: [...filters.tagsSelected, id], tagsExcluded: [] });
    }
    setTagQuery("");
  };

  const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD });
  const tagResults = tagQuery.trim() ? fuse.search(tagQuery).map((r) => r.item) : tags;

  const tagState = (id: string) =>
    filters.tagsSelected.includes(id) ? "selected" : filters.tagsExcluded.includes(id) ? "excluded" : "none";

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-2 dark:border-neutral-800 dark:bg-neutral-900">
      <input
        value={filters.q}
        onChange={(e) => onChange({ ...filters, q: e.target.value })}
        placeholder="Buscar…"
        aria-label="Filtro de texto"
        className="w-48 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
      />

      <div className="relative">
        <button
          className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          onClick={() => setTagOpen((v) => !v)}
          aria-label="Filtro de tags"
        >
          tags {filters.tagsSelected.length + filters.tagsExcluded.length > 0 && `(${filters.tagsSelected.length + filters.tagsExcluded.length})`}
        </button>
        {tagOpen && (
          <div className="absolute left-0 top-full z-20 mt-1 w-48 rounded-md border border-neutral-300 bg-white p-2 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
            <input
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              placeholder="Filtrar tags…"
              aria-label="Buscar tag"
              className="mb-2 w-full rounded-md border border-neutral-300 px-2 py-1 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            />
            <ul className="max-h-48 overflow-y-auto">
              {tagResults.map((t) => {
                const state = tagState(t.id);
                return (
                  <li key={t.id}>
                    <button
                      className={`w-full rounded px-2 py-1 text-left text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                        state === "selected" ? "font-semibold text-neutral-900 dark:text-white" : state === "excluded" ? "text-neutral-400 line-through" : ""
                      }`}
                      onClick={() => cycleTag(t.id)}
                    >
                      {t.name} {state === "selected" ? "✓" : state === "excluded" ? "✗" : ""}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <button
        className={`rounded-md border px-3 py-1.5 text-xs dark:text-neutral-100 ${filters.last24h ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900" : "border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-800"}`}
        onClick={() => {
          const next = !filters.last24h;
          onChange({ ...filters, last24h: next, last7d: next ? false : filters.last7d, dateFrom: next ? "" : filters.dateFrom, dateTo: next ? "" : filters.dateTo });
        }}
        aria-pressed={filters.last24h}
      >
        Last 24h
      </button>
      <button
        className={`rounded-md border px-3 py-1.5 text-xs dark:text-neutral-100 ${filters.last7d ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900" : "border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-800"}`}
        onClick={() => {
          const next = !filters.last7d;
          onChange({ ...filters, last7d: next, last24h: next ? false : filters.last24h, dateFrom: next ? "" : filters.dateFrom, dateTo: next ? "" : filters.dateTo });
        }}
        aria-pressed={filters.last7d}
      >
        Last 7 days
      </button>

      <input
        type="date"
        value={filters.dateFrom}
        onChange={(e) => onChange({ ...filters, dateFrom: e.target.value, last24h: false, last7d: false })}
        aria-label="Fecha desde"
        className="rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-800"
      />
      <span className="text-xs text-neutral-400">→</span>
      <input
        type="date"
        value={filters.dateTo}
        onChange={(e) => onChange({ ...filters, dateTo: e.target.value, last24h: false, last7d: false })}
        aria-label="Fecha hasta"
        className="rounded-md border border-neutral-300 bg-white px-2 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-800"
      />
    </div>
  );
}
