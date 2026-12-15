"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, SlidersHorizontal, Tag as TagIcon, Trash2, X } from "lucide-react";
import { api, type SavedView, type SummitOrder, type Tag } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";

export type BoardCriteria = {
  text: string;
  tagIds: string[];
  order: SummitOrder;
  includeArchived: boolean;
};

/**
 * Barra de filtros, vistas guardadas y orden del tablero
 * (docs/summit/spec/filtering.md §1–§3, R16).
 */
export default function FilterBar({
  criteria,
  onChange,
  onApplyView,
}: {
  criteria: BoardCriteria;
  onChange: (patch: Partial<BoardCriteria>) => void;
  onApplyView: (criteria: BoardCriteria) => void;
}) {
  const { t } = useI18n();
  const [tags, setTags] = useState<Tag[]>([]);
  const [views, setViews] = useState<SavedView[]>([]);
  const [viewName, setViewName] = useState("");
  const [selectedView, setSelectedView] = useState("");
  const [textDraft, setTextDraft] = useState(criteria.text);
  const [confirmDeleteView, setConfirmDeleteView] = useState<SavedView | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const tagsRef = useRef<HTMLDivElement>(null);
  const viewsRef = useRef<HTMLDivElement>(null);

  const reload = useCallback(async () => {
    const [allTags, allViews] = await Promise.all([api.getTags(), api.getSavedViews()]);
    setTags(allTags);
    setViews(allViews);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setTextDraft(criteria.text);
  }, [criteria.text]);

  useEffect(() => {
    if (textDraft === criteria.text) return;
    const id = setTimeout(() => onChange({ text: textDraft }), 250);
    return () => clearTimeout(id);
  }, [textDraft, criteria.text, onChange]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (tagsOpen && tagsRef.current && !tagsRef.current.contains(e.target as Node)) {
        setTagsOpen(false);
      }
      if (viewsOpen && viewsRef.current && !viewsRef.current.contains(e.target as Node)) {
        setViewsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setTagsOpen(false);
        setViewsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [tagsOpen, viewsOpen]);

  const toggleTag = (tagId: string) => {
    const tagIds = criteria.tagIds.includes(tagId)
      ? criteria.tagIds.filter((id) => id !== tagId)
      : [...criteria.tagIds, tagId];
    onChange({ tagIds });
  };

  const saveView = async () => {
    const name = viewName.trim();
    if (!name) return;
    await api.createSavedView(name, criteria);
    setViewName("");
    await reload();
  };

  const deleteView = async (id: string) => {
    await api.deleteSavedView(id);
    if (selectedView === id) setSelectedView("");
    await reload();
  };

  const selectedCount = criteria.tagIds.length;
  const hasTextOrTags = criteria.text.trim().length > 0 || selectedCount > 0;
  const activeFilterCount =
    (criteria.text.trim().length > 0 ? 1 : 0) +
    selectedCount +
    (criteria.order !== "manual" ? 1 : 0);

  return (
    <div
      role="region"
      aria-label={t("summit.boardFilters")}
      className="flex flex-col gap-2 border-b border-subtle bg-surface px-3 py-2 md:px-4"
    >
      <div className="flex items-center justify-between md:hidden">
        <Button
          variant={activeFilterCount > 0 ? "primary" : "secondary"}
          size="xs"
          aria-expanded={mobileOpen}
          data-testid="summit-mobile-filters-toggle"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center gap-1.5"
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          <span>
            {t("summit.filters")}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </span>
          <ChevronDown
            className={`h-3 w-3 transition-transform duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] ${mobileOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </Button>
      </div>
      <div
        className={`${
          mobileOpen ? "flex" : "hidden md:flex"
        } flex-wrap items-center gap-2`}
      >
      <Input
        uiSize="xs"
        value={textDraft}
        aria-label={t("summit.filterText")}
        placeholder={t("summit.searchPlaceholder")}
        onChange={(e) => setTextDraft(e.target.value)}
        className="w-full sm:w-56"
      />

      <div ref={tagsRef} className="relative">
        <Button
          variant={selectedCount > 0 ? "primary" : "secondary"}
          size="xs"
          aria-expanded={tagsOpen}
          aria-haspopup="menu"
          onClick={() => setTagsOpen((v) => !v)}
          className="inline-flex items-center gap-1"
        >
          <TagIcon className="h-3 w-3" aria-hidden="true" />
          <span>
            {t("summit.tags")}
            {selectedCount > 0 ? ` (${selectedCount})` : ""}
          </span>
          <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
        </Button>

        {tagsOpen && (
          <Popover
            role="menu"
            aria-label={t("summit.tags")}
            className="absolute left-0 top-full z-40 mt-1.5 w-56 p-2"
          >
            {tags.length === 0 ? (
              <p className="px-1 py-2 text-xs text-ink-muted">Sin tags</p>
            ) : (
              <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                {tags.map((tag) => {
                  const active = criteria.tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={active}
                      aria-label={`Filtrar por tag ${tag.name}`}
                      onClick={() => toggleTag(tag.id)}
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs transition-colors ${
                        active
                          ? "bg-accent-soft font-semibold text-accent-ink"
                          : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                      }`}
                    >
                      <span className="truncate">{tag.name}</span>
                      {active && <span>✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </Popover>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Select
          uiSize="xs"
          aria-label={t("summit.cardOrder")}
          value={criteria.order}
          onChange={(e) => onChange({ order: e.target.value as SummitOrder })}
        >
          <option value="manual">{t("summit.order.manual")}</option>
          <option value="dueDate">{t("summit.order.dueDate")}</option>
          <option value="priority">{t("summit.order.priority")}</option>
        </Select>

        <div ref={viewsRef} className="relative">
          <Button
            variant="secondary"
            size="xs"
            aria-expanded={viewsOpen}
            aria-haspopup="menu"
            onClick={() => setViewsOpen((v) => !v)}
            className="inline-flex items-center gap-1"
          >
            <Bookmark className="h-3 w-3" aria-hidden="true" />
            <span>{t("summit.views")}</span>
            <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
          </Button>

          {viewsOpen && (
            <Popover
              role="menu"
              aria-label={t("summit.savedViews")}
              className="absolute left-0 top-full z-40 mt-1.5 w-64 space-y-2 p-2.5 md:right-auto"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {t("summit.savedViews")}
              </div>
              {views.length === 0 ? (
                <p className="text-xs text-ink-muted">{t("summit.noSavedViews")}</p>
              ) : (
                <ul className="max-h-44 space-y-1 overflow-y-auto">
                  {views.map((view) => (
                    <li
                      key={view.id}
                      className="flex items-center justify-between gap-1 rounded-md px-1.5 py-1 hover:bg-surface-hover"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedView(view.id);
                          onApplyView(view.criteria);
                          setViewsOpen(false);
                        }}
                        className={`flex-1 truncate text-left text-xs ${
                          selectedView === view.id
                            ? "font-semibold text-accent-ink"
                            : "text-ink-primary"
                        }`}
                      >
                        {view.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Borrar vista ${view.name}`}
                        onClick={() => setConfirmDeleteView(view)}
                        className="rounded p-0.5 text-ink-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center gap-1 border-t border-subtle pt-2">
                <Input
                  uiSize="xs"
                  value={viewName}
                  aria-label={t("summit.viewName")}
                  placeholder={t("summit.viewNamePlaceholder")}
                  onChange={(e) => setViewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void saveView();
                  }}
                  className="flex-1"
                />
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => void saveView()}
                >
                  {t("summit.saveView")}
                </Button>
              </div>
            </Popover>
          )}
        </div>

        {hasTextOrTags && (
          <Button
            variant="ghost"
            size="xs"
            title="Limpiar filtros"
            onClick={() => {
              setTextDraft("");
              onChange({ text: "", tagIds: [] });
            }}
            className="inline-flex items-center gap-1 text-ink-muted hover:text-ink-primary"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span>Limpiar</span>
          </Button>
        )}
      </div>
      </div>

      {confirmDeleteView && (
        <ConfirmDialog
          title={t("summit.deleteViewTitle")}
          body={t("summit.deleteViewBody")}
          confirmLabel={t("summit.deleteView")}
          onCancel={() => setConfirmDeleteView(null)}
          onConfirm={() => {
            const id = confirmDeleteView.id;
            setConfirmDeleteView(null);
            void deleteView(id);
          }}
        />
      )}
    </div>
  );
}
