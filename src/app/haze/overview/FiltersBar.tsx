"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpDown, Check, Shuffle, X } from "lucide-react";
import { api, type Tag } from "@/lib/api";
import Fuse from "fuse.js";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";
import { getTagColorDef } from "@/lib/tagColors";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";

/**
 * FiltersBar — topbar sticky de Overview (overview.md §2, R3–R5).
 * - Texto: fuzzy sobre contentMdx (umbral 0.6) — se resuelve en el API.
 * - Tags: picker fuzzy sin creación, tri-state (non-selected → selected → excluded, AND/OR).
 * - Fecha: quickfilters Last 24h / Last 7d (toggles) + rango de fechas. Los toggles
 *   se desactivan al elegir rango.
 */
export type HazeSortOrder = "custom" | "newest" | "oldest" | "longest" | "shortest";

export type OverviewFilters = {
  q: string;
  tagsSelected: string[];
  tagsExcluded: string[];
  untagged: boolean;
  dateFrom: string;
  dateTo: string;
  last24h: boolean;
  last7d: boolean;
  sortBy: HazeSortOrder;
};

type Props = {
  filters: OverviewFilters;
  onChange: (f: OverviewFilters) => void;
  onShuffle?: () => void;
  onHoverTagChange?: (tagId: string | null) => void;
};

const FUZZY_THRESHOLD = 0.6;

export default function FiltersBar({ filters, onChange, onShuffle, onHoverTagChange }: Props) {
  const [tagLuminanceCap] = useTagLuminanceCap();
  const [tags, setTags] = useState<Tag[]>([]);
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
      onChange({ ...filters, untagged: false, tagsSelected: filters.tagsSelected.filter((x) => x !== id), tagsExcluded: [...filters.tagsExcluded, id] });
    } else if (filters.tagsExcluded.includes(id)) {
      onChange({ ...filters, untagged: false, tagsExcluded: filters.tagsExcluded.filter((x) => x !== id), tagsSelected: [...filters.tagsSelected, id] });
    } else {
      onChange({ ...filters, untagged: false, tagsSelected: [...filters.tagsSelected, id] });
    }
    setTagQuery("");
  };

  const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD });
  const tagResults = tagQuery.trim() ? fuse.search(tagQuery).map((r) => r.item) : tags;

  const tagState = (id: string) =>
    filters.tagsSelected.includes(id) ? "selected" : filters.tagsExcluded.includes(id) ? "excluded" : "none";

  const quickColoredTags = tags.filter((tg) => Boolean(getTagColorDef(tg.color))).slice(0, 5);

  const toggleQuickTag = (id: string) => {
    const isSel = filters.tagsSelected.includes(id);
    onChange({
      ...filters,
      untagged: false,
      tagsExcluded: filters.tagsExcluded.filter((x) => x !== id),
      tagsSelected: isSel
        ? filters.tagsSelected.filter((x) => x !== id)
        : [...filters.tagsSelected, id],
    });
  };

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
        variant={filters.untagged ? "primary" : "secondary"}
        size="xs"
        data-filter-untagged="true"
        className={filters.untagged ? "rounded-full shadow-sm" : "rounded-full bg-surface shadow-sm"}
        onClick={() => {
          const next = !filters.untagged;
          onChange({
            ...filters,
            untagged: next,
            tagsSelected: next ? [] : filters.tagsSelected,
            tagsExcluded: next ? [] : filters.tagsExcluded,
          });
        }}
        aria-pressed={filters.untagged}
      >
        {t("haze.filterUntagged")}
      </Button>

      {quickColoredTags.length > 0 && (
        <div
          data-testid="haze-quick-tag-pills"
          className="hidden items-center gap-1 sm:flex"
        >
          {quickColoredTags.map((tg, idx) => {
            const colorDef = getTagColorDef(tg.color, tagLuminanceCap)!;
            const active = filters.tagsSelected.includes(tg.id);
            const responsiveCls =
              idx === 3 ? "hidden md:inline-flex" : idx === 4 ? "hidden lg:inline-flex" : "inline-flex";
            return (
              <button
                key={tg.id}
                type="button"
                data-testid={`quick-tag-${tg.name}`}
                aria-pressed={active}
                onClick={() => toggleQuickTag(tg.id)}
                onMouseEnter={() => onHoverTagChange?.(tg.id)}
                onMouseLeave={() => onHoverTagChange?.(null)}
                onFocus={() => onHoverTagChange?.(tg.id)}
                onBlur={() => onHoverTagChange?.(null)}
                style={colorDef.pillStyle}
                className={`${responsiveCls} items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all ${colorDef.pillClass} ${FOCUS_RING} ${
                  active ? "ring-2 ring-accent ring-offset-1 ring-offset-canvas" : "opacity-85 hover:opacity-100"
                }`}
              >
                <span>{tg.name}</span>
              </button>
            );
          })}
        </div>
      )}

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

      <div className="relative flex items-center">
        <ArrowUpDown
          className="pointer-events-none absolute left-2.5 h-3 w-3 text-ink-muted"
          aria-hidden="true"
        />
        <select
          data-testid="haze-sort-select"
          aria-label={t("haze.sortLabel")}
          value={filters.sortBy}
          onChange={(e) =>
            onChange({ ...filters, sortBy: e.target.value as HazeSortOrder })
          }
          className={`h-7 cursor-pointer appearance-none rounded-full border border-subtle bg-surface pl-7 pr-3 text-xs font-medium text-ink-primary shadow-sm transition-colors hover:border-default ${FOCUS_RING}`}
        >
          <option value="custom">{t("haze.sortCustom")}</option>
          <option value="newest">{t("haze.sortNewest")}</option>
          <option value="oldest">{t("haze.sortOldest")}</option>
          <option value="longest">{t("haze.sortLongest")}</option>
          <option value="shortest">{t("haze.sortShortest")}</option>
        </select>
      </div>

      {onShuffle && (
        <Button
          variant="secondary"
          size="xs"
          data-testid="haze-shuffle-btn"
          aria-label={t("haze.shuffle")}
          title={t("haze.shuffle")}
          onClick={onShuffle}
          className="hidden rounded-full bg-surface shadow-sm sm:inline-flex"
        >
          <Shuffle className="h-3 w-3" aria-hidden="true" />
          <span>{t("haze.shuffle")}</span>
        </Button>
      )}
    </div>
  );
}
