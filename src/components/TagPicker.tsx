"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus, Tag as TagIcon, X } from "lucide-react";
import { api, type Tag } from "@/lib/api";
import Fuse from "fuse.js";
import { FOCUS_RING } from "./ui/Button";
import { Badge } from "./ui/Badge";
import { Input } from "./ui/Input";
import { Popover } from "./ui/Popover";
import { AlertBanner } from "./ui/EmptyState";
import { useI18n } from "@/lib/i18n";
import {
  getTagColorDef,
} from "@/lib/tagColors";

/**
 * TagPicker — botón "tags" + dropdown fuzzy.
 *
 * Componente compartido por Haze (`capture.md` R6–R10) y Summit
 * (`card-detail.md` R9). No conoce la entidad: recibe los tags seleccionados y
 * devuelve el array de ids (technical.md §7).
 */
type SelectableTag = Tag & { source?: "manual" | "auto" };

type Props = {
  /** Tags actualmente asociados al recurso. */
  selected: SelectableTag[];
  onChange: (tagIds: string[]) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Sin recurso sobre el que operar (p. ej. Haze aún no guardado). */
  disabled?: boolean;
  /** Permite elegir/editar `Tag.color` desde la paleta predefinida (capture.md R34). */
  allowColor?: boolean;
  onTagUpdated?: (tag: Tag) => void;
  /** Modo compacto (p. ej. pie de HazeCard): solo botón `+` sin pills duplicadas. */
  compact?: boolean;
  dropdownPlacement?: "top" | "bottom";
  triggerTestId?: string;
  triggerLabel?: string;
};

const FUZZY_THRESHOLD = 0.45;
const MAX_RESULTS = 16;

function ColorDotRow({
  testIdPrefix,
  current,
  onPick,
  noColorLabel,
  customColorLabel,
}: {
  testIdPrefix: string;
  current: string | null | undefined;
  onPick: (color: string | null) => void;
  noColorLabel: string;
  customColorLabel: string;
}) {
  const customHex = getTagColorDef(current, 100)?.hex ?? "#3b82f6";
  return (
    <>
      <button
        type="button"
        aria-label={noColorLabel}
        title={noColorLabel}
        onClick={() => onPick(null)}
        className={`h-3.5 w-3.5 rounded-full border border-default ${
          current === null ? "ring-2 ring-accent ring-offset-1 ring-offset-surface" : ""
        }`}
      />
      <input
        type="color"
        aria-label={customColorLabel}
        data-testid={`${testIdPrefix}-custom`}
        value={customHex}
        onChange={(e) => onPick(e.target.value)}
        className="h-4 w-4 cursor-pointer rounded-full border border-subtle bg-transparent p-0"
      />
      {current && (
        <span className="font-mono text-[10px] text-ink-muted">
          {getTagColorDef(current, 100)?.hex ?? current}
        </span>
      )}
    </>
  );
}

export default function TagPicker({
  selected,
  onChange,
  open,
  setOpen,
  disabled = false,
  allowColor = false,
  onTagUpdated,
  compact = false,
  dropdownPlacement = "top",
  triggerTestId,
  triggerLabel,
}: Props) {
  const { t } = useI18n();
  const [tags, setTags] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [createColor, setCreateColor] = useState<string | null | undefined>(undefined);
  const [editingColorTagId, setEditingColorTagId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (compact && !open) return;
    api.getTags().then(setTags).catch((err) => {
      console.error("[TagPicker]", err);
      setError(t("tag.errorLoad"));
    });
  }, [compact, open, t]);

  // Foco automático al abrir.
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
      setQuery("");
      setHighlightIdx(0);
      setCreateColor(null);
      setEditingColorTagId(null);
    }
  }, [open]);

  // Cerrar al click fuera.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentTagIds = new Set(selected.map((t) => t.id));

  const results = (() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return tags as (Tag | { __create: true; name: string })[];
    }
    const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD, ignoreLocation: true });
    const matches = fuse.search(q);
    const exact = tags.find((t) => t.name.toLowerCase() === q);
    if (exact) {
      // Exact match arriba + pre-seleccionado; el resto sigue orden fuzzy.
      const rest = matches
        .map((m) => m.item)
        .filter((t) => t.id !== exact.id);
      return [exact, ...rest];
    }
    const items = matches.map((m) => m.item);
    return items.length === 0 ? [{ __create: true, name: q }] : [...items, { __create: true, name: q }];
  })();

  const visible = results.slice(0, MAX_RESULTS);

  const toggleTag = (tag: Tag) => {
    if (disabled) return;
    const next = new Set(currentTagIds);
    if (next.has(tag.id)) next.delete(tag.id);
    else next.add(tag.id);
    onChange([...next]);
  };

  const createTag = async (name: string) => {
    if (disabled || !name.trim()) return;
    try {
      const created = await api.createTag(name.trim(), allowColor ? createColor : undefined);
      const next = new Set(currentTagIds);
      next.add(created.id);
      onChange([...next]);
      setTags((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
      setCreateColor(undefined);
      setOpen(false);
    } catch (err) {
      console.error("[TagPicker]", err);
      setError(t("tag.errorLoad"));
    }
  };

  const updateColor = async (tag: Tag, color: string | null) => {
    try {
      const updated = await api.updateTagColor(tag.id, color);
      setTags((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      onTagUpdated?.(updated);
      setEditingColorTagId(null);
    } catch (err) {
      console.error("[TagPicker]", err);
      setError(t("tag.errorLoad"));
    }
  };

  const removePill = (tagId: string) => {
    if (disabled) return;
    const next = new Set(currentTagIds);
    next.delete(tagId);
    onChange([...next]);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => (visible.length === 0 ? 0 : Math.min(i + 1, visible.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = visible[highlightIdx] ?? visible[0];
      if (!item) return;
      if ("__create" in item && item.__create) {
        void createTag(item.name);
      } else {
        toggleTag(item as Tag);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className={compact ? "relative flex items-center" : "relative flex items-center gap-2"}>
      {compact ? (
        <button
          type="button"
          data-testid={triggerTestId}
          aria-label={triggerLabel ?? t("tag.button")}
          title={triggerLabel ?? t("tag.button")}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          disabled={disabled}
          className={`flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary disabled:opacity-50 ${FOCUS_RING}`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : (
        <button
          className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-secondary hover:bg-surface-hover ${FOCUS_RING}`}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          disabled={disabled}
        >
          <TagIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("tag.button")}</span>
        </button>
      )}

      {/* Pills (R9, R34) */}
      {!compact && (
        <div className="flex flex-wrap items-center gap-1">
          {selected.map((tag) => {
            const colorDef = getTagColorDef(tag.color);
            const isAuto = tag.source === "auto";
            return (
              <Badge
                key={tag.id}
                variant={colorDef ? "custom" : "neutral"}
                data-tag-color={tag.color ?? ""}
                data-tag-source={isAuto ? "auto" : "manual"}
                title={isAuto ? t("tag.autoBadge") : undefined}
                style={colorDef?.pillStyle}
                className={`group ${colorDef ? `border ${colorDef.pillClass}` : ""}`}
              >
                {tag.name}
                <button
                  className={`hidden rounded text-ink-muted hover:text-danger group-hover:block focus-visible:block ${FOCUS_RING}`}
                  onClick={() => removePill(tag.id)}
                  aria-label={t("tag.remove").replace("{name}", tag.name)}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}

      {/* Dropdown */}
      {open && (
        <Popover
          className={`absolute left-0 w-56 max-w-[calc(100vw-2rem)] p-2 ${
            dropdownPlacement === "bottom" ? "top-full z-50 mt-1" : "bottom-full z-10 mb-1"
          }`}
        >
          {error && <AlertBanner className="mb-1.5">{error}</AlertBanner>}
          <Input
            ref={inputRef}
            uiSize="xs"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightIdx(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={t("tag.searchPlaceholder")}
            aria-label={t("tag.searchPlaceholder")}
            className="mb-1.5 w-full"
          />
          <ul className="max-h-44 space-y-0.5 overflow-y-auto text-xs">
            {visible.length === 0 && (
              <li className="px-2 py-1.5 text-ink-muted">{t("common.noResults")}</li>
            )}
            {visible.map((item, i) => {
              const isCreate = "__create" in item && item.__create;
              const tagItem = isCreate ? null : (item as Tag);
              const name = isCreate ? t("tag.create").replace("{name}", item.name) : tagItem!.name;
              const exact = !isCreate && query.trim().toLowerCase() === tagItem!.name.toLowerCase();
              const isSelected = tagItem ? currentTagIds.has(tagItem.id) : false;
              const tagColorDef = tagItem ? getTagColorDef(tagItem.color) : null;
              return (
                <li key={isCreate ? `create-${item.name}` : tagItem!.id}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onMouseEnter={() => setHighlightIdx(i)}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs text-ink-primary transition-colors ${FOCUS_RING} ${
                        i === highlightIdx ? "bg-surface-hover" : "hover:bg-surface-hover"
                      } ${exact ? "font-semibold" : ""}`}
                      onClick={() => {
                        if (isCreate) void createTag(item.name);
                        else toggleTag(tagItem!);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {isCreate ? (
                          <Plus className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                        ) : tagColorDef ? (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: tagColorDef.hex }}
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="truncate">{name}</span>
                      </span>
                      {isSelected && (
                        <Check className="h-3 w-3 shrink-0 text-success" aria-hidden="true" />
                      )}
                    </button>
                    {allowColor && tagItem && (
                      <button
                        type="button"
                        data-testid={`tag-color-btn-${tagItem.name}`}
                        aria-label={t("tag.color")}
                        title={t("tag.color")}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingColorTagId((prev) => (prev === tagItem.id ? null : tagItem.id));
                        }}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md hover:bg-surface-hover ${FOCUS_RING}`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            tagColorDef ? tagColorDef.dotClass : "border border-default bg-transparent"
                          }`}
                          style={tagColorDef ? { backgroundColor: tagColorDef.hex } : undefined}
                        />
                      </button>
                    )}
                  </div>
                  {allowColor && isCreate && (
                    <div
                      data-testid="tag-create-colors"
                      className="mt-1 flex items-center gap-1.5 border-t border-subtle/60 px-2 pt-1.5 pb-0.5"
                    >
                      <ColorDotRow
                        testIdPrefix="tag-create-color"
                        current={createColor}
                        onPick={setCreateColor}
                        noColorLabel={t("tag.noColor")}
                        customColorLabel={t("tag.customColor")}
                      />
                    </div>
                  )}
                  {allowColor && tagItem && editingColorTagId === tagItem.id && (
                    <div
                      data-testid={`tag-edit-colors-${tagItem.name}`}
                      className="mt-1 flex items-center gap-1.5 rounded-md bg-surface-subtle/70 px-2 py-1"
                    >
                      <ColorDotRow
                        testIdPrefix={`tag-edit-color-${tagItem.name}`}
                        current={tagItem.color ?? null}
                        onPick={(color) => void updateColor(tagItem, color)}
                        noColorLabel={t("tag.noColor")}
                        customColorLabel={t("tag.customColor")}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Popover>
      )}
    </div>
  );
}
