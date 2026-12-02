"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { api } from "@/lib/api";
import Fuse from "fuse.js";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";

/**
 * FiltersBar — topbar sticky de Overview (overview.md §2, R3–R5).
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
  const [error, setError] = useState<string | null>(null);
  const tagWrapRef = useRef<HTMLDivElement | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    api.getTags().then(setTags).catch((err) => {
      console.error(err);
      setError(t("haze.errorLoadTags"));
    });
  }, [t]);

  useEffect(() => {
    if (!tagOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (tagWrapRef.current && !tagWrapRef.current.contains(e.target as Node)) {
        setTagOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTagOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [tagOpen]);

  const cycleTag = (id: string) => {
    if (filters.tagsSelected.includes(id)) {
      onChange({ ...filters, tagsSelected: filters.tagsSelected.filter((x) => x !== id), tagsExcluded: [...filters.tagsExcluded, id] });
    } else if (filters.tagsExcluded.includes(id)) {
      onChange({ ...filters, tagsExcluded: filters.tagsExcluded.filter((x) => x !== id), tagsSelected: [...filters.tagsSelected, id] });
    } else {
      onChange({ ...filters, tagsSelected: [...filters.tagsSelected, id] });
    }
    setTagQuery("");
  };

  const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD });
  const tagResults = tagQuery.trim() ? fuse.search(tagQuery).map((r) => r.item) : tags;

  const tagState = (id: string) =>
    filters.tagsSelected.includes(id) ? "selected" : filters.tagsExcluded.includes(id) ? "excluded" : "none";

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-canvas/85 px-3 py-1.5 backdrop-blur-md md:px-4 md:py-2">
      <Input
        uiSize="xs"
        value={filters.q}
        onChange={(e) => onChange({ ...filters, q: e.target.value })}
        placeholder={t("haze.filterText")}
        aria-label={t("haze.filterText")}
        className="min-w-[140px] flex-1 rounded-full bg-surface shadow-sm sm:w-48 sm:flex-none"
      />

      <div ref={tagWrapRef} className="relative">
        <Button
          variant="secondary"
          size="xs"
          data-filter-tags="true"
          className="rounded-full bg-surface shadow-sm"
          onClick={() => setTagOpen((v) => !v)}
          aria-label={t("haze.filterTags")}
          aria-expanded={tagOpen}
        >
          {t("haze.tagsCount").replace("(N)", String(filters.tagsSelected.length + filters.tagsExcluded.length))}
        </Button>
        {tagOpen && (
          <Popover className="absolute right-0 top-full z-20 mt-1 w-48 max-w-[calc(100vw-2rem)] p-2 sm:left-0 sm:right-auto">
            {error && <AlertBanner className="mb-1">{error}</AlertBanner>}
            <Input
              uiSize="xs"
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              placeholder={t("haze.filterTagSearch")}
              aria-label={t("haze.filterTagSearch")}
              className="mb-2 w-full"
            />
            <ul className="max-h-48 overflow-y-auto">
              {tagResults.map((t) => {
                const state = tagState(t.id);
                return (
                  <li key={t.id}>
                    <button
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING} ${
                        state === "selected" ? "font-semibold" : state === "excluded" ? "text-ink-muted line-through" : ""
                      }`}
                      onClick={() => cycleTag(t.id)}
                    >
                      <span>{t.name}</span>
                      {state === "selected" && <Check className="h-3 w-3 text-success" aria-hidden="true" />}
                      {state === "excluded" && <X className="h-3 w-3 text-danger" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Popover>
        )}
      </div>

      <Button
        variant={filters.last24h ? "primary" : "secondary"}
        size="xs"
        className={filters.last24h ? "rounded-full shadow-sm" : "rounded-full bg-surface shadow-sm"}
        onClick={() => {
          const next = !filters.last24h;
          onChange({ ...filters, last24h: next, last7d: next ? false : filters.last7d, dateFrom: next ? "" : filters.dateFrom, dateTo: next ? "" : filters.dateTo });
        }}
        aria-pressed={filters.last24h}
      >
        {t("haze.last24h")}
      </Button>
      <Button
        variant={filters.last7d ? "primary" : "secondary"}
        size="xs"
        className={filters.last7d ? "rounded-full shadow-sm" : "rounded-full bg-surface shadow-sm"}
        onClick={() => {
          const next = !filters.last7d;
          onChange({ ...filters, last7d: next, last24h: next ? false : filters.last24h, dateFrom: next ? "" : filters.dateFrom, dateTo: next ? "" : filters.dateTo });
        }}
        aria-pressed={filters.last7d}
      >
        {t("haze.last7d")}
      </Button>

      <div className="flex items-center gap-1.5">
        <Input
          uiSize="xs"
          type="date"
          value={filters.dateFrom}
          onChange={(e) => onChange({ ...filters, dateFrom: e.target.value, last24h: false, last7d: false })}
          aria-label={t("haze.filterDateFrom")}
          className="rounded-full bg-surface shadow-sm"
        />
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
        <Input
          uiSize="xs"
          type="date"
          value={filters.dateTo}
          onChange={(e) => onChange({ ...filters, dateTo: e.target.value, last24h: false, last7d: false })}
          aria-label={t("haze.filterDateTo")}
          className="rounded-full bg-surface shadow-sm"
        />
      </div>
    </div>
  );
}
