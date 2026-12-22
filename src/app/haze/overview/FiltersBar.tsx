"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpDown,
  Calendar,
  Check,
  ChevronDown,
  Search,
  Shuffle,
  Tag as TagIcon,
  X,
} from "lucide-react";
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
 * FiltersBar — barra única sticky de Overview (overview.md §2, R3–R5, R14–R17).
 * - Izquierda: buscador (`/`, botón `×`), popover único de `Tags` (con `Sin tag` y pills de color), popover de `Fecha`, `Limpiar`.
 * - Centro (`centerSlot`): `DeskSwitcher` inline con miniaturas centradas.
 * - Derecha: ordenación con chevron visible y botón `Reordenar`.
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
  onReorganizeAll?: () => void;
  onHoverTagChange?: (tagId: string | null) => void;
  resultsCount?: number;
  centerSlot?: ReactNode;
  rightSlot?: ReactNode;
};

const FUZZY_THRESHOLD = 0.6;

function formatShortDate(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export default function FiltersBar({
  filters,
  onChange,
  onShuffle,
  onReorganizeAll,
  onHoverTagChange,
  resultsCount,
  centerSlot,
  rightSlot,
}: Props) {
  const [tagLuminanceCap] = useTagLuminanceCap();
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagQuery, setTagQuery] = useState("");
  const [tagOpen, setTagOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [activeTagIdx, setActiveTagIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tagWrapRef = useRef<HTMLDivElement | null>(null);
  const tagBtnRef = useRef<HTMLButtonElement | null>(null);
  const tagSearchInputRef = useRef<HTMLInputElement | null>(null);
  const dateWrapRef = useRef<HTMLDivElement | null>(null);
  const dateBtnRef = useRef<HTMLButtonElement | null>(null);
  const reorderWrapRef = useRef<HTMLDivElement | null>(null);
  const reorderMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    api.getTags().then(setTags).catch((err) => {
      console.error(err);
      setError(t("haze.errorLoadTags"));
    });
  }, [t]);

  // Global `/` shortcut to focus search input when focus is not in an input/editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Outside click & Escape for Tags popover
  useEffect(() => {
    if (!tagOpen) return;
    setTimeout(() => tagSearchInputRef.current?.focus(), 0);
    const onMouseDown = (e: MouseEvent) => {
      if (tagWrapRef.current && !tagWrapRef.current.contains(e.target as Node)) {
        setTagOpen(false);
        onHoverTagChange?.(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTagOpen(false);
        onHoverTagChange?.(null);
        tagBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [tagOpen, onHoverTagChange]);

  // Outside click & Escape for Date popover
  useEffect(() => {
    if (!dateOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (dateWrapRef.current && !dateWrapRef.current.contains(e.target as Node)) {
        setDateOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDateOpen(false);
        dateBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dateOpen]);

  // Outside click & Escape for Reorder popover
  useEffect(() => {
    if (!reorderOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (reorderWrapRef.current && !reorderWrapRef.current.contains(e.target as Node)) {
        setReorderOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setReorderOpen(false);
        reorderMenuBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [reorderOpen]);

  const cycleTag = (id: string) => {
    if (filters.tagsSelected.includes(id)) {
      onChange({
        ...filters,
        untagged: false,
        tagsSelected: filters.tagsSelected.filter((x) => x !== id),
        tagsExcluded: [...filters.tagsExcluded, id],
      });
    } else if (filters.tagsExcluded.includes(id)) {
      onChange({
        ...filters,
        untagged: false,
        tagsExcluded: filters.tagsExcluded.filter((x) => x !== id),
      });
    } else {
      onChange({
        ...filters,
        untagged: false,
        tagsSelected: [...filters.tagsSelected, id],
      });
    }
    setTagQuery("");
  };

  const toggleUntagged = () => {
    const next = !filters.untagged;
    onChange({
      ...filters,
      untagged: next,
      tagsSelected: next ? [] : filters.tagsSelected,
      tagsExcluded: next ? [] : filters.tagsExcluded,
    });
  };

  const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD });
  const tagResults = tagQuery.trim() ? fuse.search(tagQuery).map((r) => r.item) : tags;

  useEffect(() => {
    setActiveTagIdx((prev) => Math.min(prev, tagResults.length));
  }, [tagResults.length]);

  const tagState = (id: string) =>
    filters.tagsSelected.includes(id)
      ? "selected"
      : filters.tagsExcluded.includes(id)
        ? "excluded"
        : "none";

  const activeTagFiltersCount = filters.tagsSelected.length + filters.tagsExcluded.length;
  const hasDateFilter = Boolean(
    filters.last24h || filters.last7d || filters.dateFrom || filters.dateTo
  );
  const hasActiveFilters = Boolean(
    filters.q.trim() || filters.untagged || activeTagFiltersCount > 0 || hasDateFilter
  );

  const dateSummaryLabel = filters.last24h
    ? t("haze.last24h")
    : filters.last7d
      ? t("haze.last7d")
      : filters.dateFrom && filters.dateTo
        ? `${formatShortDate(filters.dateFrom)} – ${formatShortDate(filters.dateTo)}`
        : filters.dateFrom
          ? `≥ ${formatShortDate(filters.dateFrom)}`
          : filters.dateTo
            ? `≤ ${formatShortDate(filters.dateTo)}`
            : t("haze.filterDate");

  const clearDateFilter = () => {
    onChange({
      ...filters,
      last24h: false,
      last7d: false,
      dateFrom: "",
      dateTo: "",
    });
  };

  const clearAllFilters = () => {
    onChange({
      ...filters,
      q: "",
      tagsSelected: [],
      tagsExcluded: [],
      untagged: false,
      dateFrom: "",
      dateTo: "",
      last24h: false,
      last7d: false,
    });
  };

  const handleTagPopoverKeyDown = (e: React.KeyboardEvent) => {
    const totalOptions = 1 + tagResults.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveTagIdx((prev) => (prev + 1) % totalOptions);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveTagIdx((prev) => (prev - 1 + totalOptions) % totalOptions);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeTagIdx === 0) {
        toggleUntagged();
      } else {
        const chosen = tagResults[activeTagIdx - 1];
        if (chosen) cycleTag(chosen.id);
      }
    }
  };

  return (
    <div
      role="search"
      aria-label={t("haze.filterText")}
      className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-canvas/85 px-3 py-1.5 backdrop-blur-md md:px-4"
    >
      {/* Left group: Search + Tags + Date + Clear */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex min-w-[150px] items-center sm:w-48">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted"
            aria-hidden="true"
          />
          <Input
            ref={searchInputRef}
            uiSize="xs"
            value={filters.q}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
            placeholder={t("haze.filterText")}
            aria-label={t("haze.filterText")}
            className="w-full rounded-full bg-surface pl-8 pr-7 shadow-sm"
          />
          {filters.q ? (
            <button
              type="button"
              data-testid="filter-clear-search-btn"
              aria-label={t("haze.filterClearSearch")}
              onClick={() => {
                onChange({ ...filters, q: "" });
                searchInputRef.current?.focus();
              }}
              className={`absolute right-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-2 hidden rounded bg-canvas/70 px-1 font-mono text-[10px] leading-tight text-ink-muted sm:inline-block"
            >
              /
            </kbd>
          )}
        </div>

        {/* Unified Tags popover (includes Sin tag + colored tag pills) */}
        <div ref={tagWrapRef} className="relative">
          <Button
            ref={tagBtnRef}
            variant={activeTagFiltersCount > 0 || filters.untagged ? "primary" : "secondary"}
            size="xs"
            data-filter-tags="true"
            className={`gap-1.5 rounded-full shadow-sm ${
              activeTagFiltersCount > 0 || filters.untagged ? "" : "bg-surface"
            }`}
            onClick={() => {
              setTagOpen((v) => !v);
              setDateOpen(false);
            }}
            aria-label={t("haze.filterTags")}
            aria-expanded={tagOpen}
          >
            <TagIcon className="h-3 w-3" aria-hidden="true" />
            <span>{t("haze.tagsLabel")}</span>
            {filters.untagged ? (
              <span className="rounded-full bg-canvas/20 px-1.5 text-[10px] font-semibold">
                {t("haze.filterUntagged")}
              </span>
            ) : activeTagFiltersCount > 0 ? (
              <span className="rounded-full bg-canvas/20 px-1.5 text-[10px] font-semibold tabular-nums">
                {activeTagFiltersCount}
              </span>
            ) : null}
          </Button>

          {tagOpen && (
            <Popover
              onKeyDown={handleTagPopoverKeyDown}
              className="absolute left-0 top-full z-20 mt-1 w-56 max-w-[calc(100vw-2rem)] p-2"
            >
              {error && <AlertBanner className="mb-1">{error}</AlertBanner>}
              <Input
                ref={tagSearchInputRef}
                uiSize="xs"
                value={tagQuery}
                onChange={(e) => {
                  setTagQuery(e.target.value);
                  setActiveTagIdx(1);
                }}
                placeholder={t("haze.filterTagSearch")}
                aria-label={t("haze.filterTagSearch")}
                className="mb-1.5 w-full"
              />
              <div className="mb-1.5 border-b border-subtle pb-1.5">
                <button
                  type="button"
                  data-filter-untagged="true"
                  aria-pressed={filters.untagged}
                  onClick={toggleUntagged}
                  onMouseEnter={() => setActiveTagIdx(0)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition-colors ${FOCUS_RING} ${
                    activeTagIdx === 0 ? "bg-surface-hover" : "hover:bg-surface-hover"
                  } ${filters.untagged ? "font-semibold text-accent" : "text-ink-primary"}`}
                >
                  <span>{t("haze.filterUntagged")}</span>
                  {filters.untagged && <Check className="h-3 w-3 text-accent" aria-hidden="true" />}
                </button>
              </div>
              <ul
                role="listbox"
                aria-label={t("haze.filterTags")}
                className="max-h-52 space-y-1 overflow-y-auto"
              >
                {tagResults.map((tg, idx) => {
                  const state = tagState(tg.id);
                  const optionIdx = idx + 1;
                  const isHighlighted = activeTagIdx === optionIdx;
                  const colorDef = getTagColorDef(tg.color, tagLuminanceCap);
                  return (
                    <li key={tg.id} role="option" aria-selected={state !== "none"}>
                      <button
                        type="button"
                        data-testid={`tag-option-${tg.name}`}
                        onClick={() => cycleTag(tg.id)}
                        onMouseEnter={() => {
                          setActiveTagIdx(optionIdx);
                          onHoverTagChange?.(tg.id);
                        }}
                        onMouseLeave={() => onHoverTagChange?.(null)}
                        className={`flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-xs ${FOCUS_RING} ${
                          isHighlighted ? "bg-surface-hover" : "hover:bg-surface-hover"
                        }`}
                      >
                        <span
                          style={
                            colorDef
                              ? { backgroundColor: colorDef.pillStyle.backgroundColor }
                              : undefined
                          }
                          className={`inline-flex max-w-[160px] items-center truncate rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            colorDef
                              ? colorDef.pillClass
                              : "bg-surface-subtle text-ink-primary"
                          } ${
                            state === "selected"
                              ? "ring-1 ring-accent"
                              : state === "excluded"
                                ? "opacity-60 line-through"
                                : ""
                          }`}
                        >
                          {tg.name}
                        </span>
                        {state === "selected" && (
                          <Check className="h-3 w-3 shrink-0 text-success" aria-hidden="true" />
                        )}
                        {state === "excluded" && (
                          <X className="h-3 w-3 shrink-0 text-danger" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-1.5 border-t border-subtle pt-1 text-[10px] text-ink-muted">
                {t("haze.tagsCycleHint")}
              </p>
            </Popover>
          )}
        </div>

        {/* Unified Date popover */}
        <div ref={dateWrapRef} className="relative">
          <div
            className={`inline-flex h-7 items-center rounded-full text-xs font-medium shadow-sm transition-colors ${
              hasDateFilter
                ? "bg-accent text-accent-fg"
                : "bg-surface text-ink-secondary hover:text-ink-primary"
            }`}
          >
            <button
              ref={dateBtnRef}
              type="button"
              data-testid="filter-date-btn"
              aria-label={t("haze.filterDate")}
              aria-expanded={dateOpen}
              onClick={() => {
                setDateOpen((v) => !v);
                setTagOpen(false);
              }}
              className={`inline-flex h-full items-center gap-1.5 rounded-full pl-2.5 ${
                hasDateFilter ? "pr-1.5" : "pr-2.5"
              } ${FOCUS_RING}`}
            >
              <Calendar className="h-3 w-3" aria-hidden="true" />
              <span>{dateSummaryLabel}</span>
            </button>
            {hasDateFilter && (
              <button
                type="button"
                data-testid="filter-date-clear-btn"
                aria-label={t("haze.filterClearDate")}
                onClick={clearDateFilter}
                className={`mr-1 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-canvas/20 ${FOCUS_RING}`}
              >
                <X className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {dateOpen && (
            <Popover
              data-testid="filter-date-popover"
              className="absolute left-0 top-full z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] p-2.5"
            >
              <div className="mb-2 flex flex-wrap gap-1.5">
                <Button
                  variant={filters.last24h ? "primary" : "secondary"}
                  size="xs"
                  className="rounded-full"
                  onClick={() => {
                    const next = !filters.last24h;
                    onChange({
                      ...filters,
                      last24h: next,
                      last7d: next ? false : filters.last7d,
                      dateFrom: next ? "" : filters.dateFrom,
                      dateTo: next ? "" : filters.dateTo,
                    });
                  }}
                  aria-pressed={filters.last24h}
                >
                  {t("haze.last24h")}
                </Button>
                <Button
                  variant={filters.last7d ? "primary" : "secondary"}
                  size="xs"
                  className="rounded-full"
                  onClick={() => {
                    const next = !filters.last7d;
                    onChange({
                      ...filters,
                      last7d: next,
                      last24h: next ? false : filters.last24h,
                      dateFrom: next ? "" : filters.dateFrom,
                      dateTo: next ? "" : filters.dateTo,
                    });
                  }}
                  aria-pressed={filters.last7d}
                >
                  {t("haze.last7d")}
                </Button>
              </div>
              <div className="space-y-1.5 border-t border-subtle pt-2">
                <label className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>{t("haze.filterDateFrom")}</span>
                  <Input
                    uiSize="xs"
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        dateFrom: e.target.value,
                        last24h: false,
                        last7d: false,
                      })
                    }
                    aria-label={t("haze.filterDateFrom")}
                    className="w-36"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span>{t("haze.filterDateTo")}</span>
                  <Input
                    uiSize="xs"
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) =>
                      onChange({
                        ...filters,
                        dateTo: e.target.value,
                        last24h: false,
                        last7d: false,
                      })
                    }
                    aria-label={t("haze.filterDateTo")}
                    className="w-36"
                  />
                </label>
              </div>
            </Popover>
          )}
        </div>

        {/* Results count + Clear all filters */}
        {hasActiveFilters && (
          <div className="flex items-center gap-1.5">
            {resultsCount !== undefined && (
              <span
                aria-live="polite"
                data-testid="filter-results-count"
                className="text-[11px] tabular-nums text-ink-muted"
              >
                {resultsCount === 1
                  ? t("haze.resultsCountOne")
                  : t("haze.resultsCount").replace("{count}", String(resultsCount))}
              </span>
            )}
            <button
              type="button"
              data-testid="filter-clear-btn"
              onClick={clearAllFilters}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
            >
              {t("haze.filterClear")}
            </button>
          </div>
        )}
      </div>

      {/* Center group: DeskSwitcher inline dock */}
      {centerSlot && (
        <div className="flex min-w-0 flex-1 items-center justify-center">
          {centerSlot}
        </div>
      )}

      {/* Right group: Sort selector (with visible chevron) + Shuffle */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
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
            className={`h-7 cursor-pointer appearance-none rounded-full bg-surface pl-7 pr-7 text-xs font-medium text-ink-primary shadow-sm transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
          >
            <option value="custom">{t("haze.sortCustom")}</option>
            <option value="newest">{t("haze.sortNewest")}</option>
            <option value="oldest">{t("haze.sortOldest")}</option>
            <option value="longest">{t("haze.sortLongest")}</option>
            <option value="shortest">{t("haze.sortShortest")}</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 h-3 w-3 text-ink-muted"
            aria-hidden="true"
          />
        </div>

        {onShuffle && (
          <div ref={reorderWrapRef} className="relative hidden sm:inline-flex">
            <div className="inline-flex items-center rounded-full border border-default bg-surface shadow-sm">
              <Button
                variant="secondary"
                size="xs"
                data-testid="haze-reorder-btn"
                aria-label={t("haze.reorder")}
                title={t("haze.reorder")}
                onClick={() => {
                  setReorderOpen(false);
                  onShuffle();
                }}
                className="rounded-l-full rounded-r-none border-0 bg-transparent shadow-none"
              >
                <Shuffle className="h-3 w-3" aria-hidden="true" />
                <span className="hidden xl:inline">{t("haze.reorder")}</span>
              </Button>
              {onReorganizeAll && (
                <button
                  ref={reorderMenuBtnRef}
                  type="button"
                  data-testid="haze-reorder-menu-btn"
                  aria-label={t("haze.reorderMenu")}
                  aria-haspopup="menu"
                  aria-expanded={reorderOpen}
                  onClick={() => setReorderOpen((v) => !v)}
                  className={`inline-flex h-7 items-center justify-center rounded-r-full border-l border-subtle px-1.5 text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                >
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
            {reorderOpen && onReorganizeAll && (
              <Popover
                role="menu"
                className="absolute right-0 top-full z-30 mt-1.5 min-w-[185px] p-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="haze-reorder-desk-btn"
                  onClick={() => {
                    setReorderOpen(false);
                    onShuffle();
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
                >
                  <Shuffle className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span>{t("haze.reorderDesk")}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="haze-reorder-all-btn"
                  onClick={() => {
                    setReorderOpen(false);
                    onReorganizeAll();
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
                >
                  <Shuffle className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span>{t("haze.reorderAll")}</span>
                </button>
              </Popover>
            )}
          </div>
        )}
        {rightSlot}
      </div>
    </div>
  );
}
