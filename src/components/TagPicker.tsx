"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Dot, Tag as TagIcon, X } from "lucide-react";
import { api, type Tag } from "@/lib/api";
import Fuse from "fuse.js";
import { FOCUS_RING } from "./ui/Button";
import { Badge } from "./ui/Badge";
import { Popover } from "./ui/Popover";
import { AlertBanner } from "./ui/EmptyState";
import { useI18n } from "@/lib/i18n";

/**
 * TagPicker — botón "tags" + dropdown fuzzy.
 *
 * Componente compartido por Haze (`capture.md` R6–R10) y Summit
 * (`card-detail.md` R9). No conoce la entidad: recibe los tags seleccionados y
 * devuelve el array de ids (technical.md §7).
 */
type Props = {
  /** Tags actualmente asociados al recurso. */
  selected: Tag[];
  onChange: (tagIds: string[]) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Sin recurso sobre el que operar (p. ej. Haze aún no guardado). */
  disabled?: boolean;
};

const FUZZY_THRESHOLD = 0.6;
const MAX_RESULTS = 16;

export default function TagPicker({
  selected,
  onChange,
  open,
  setOpen,
  disabled = false,
}: Props) {
  const { t } = useI18n();
  const [tags, setTags] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getTags().then(setTags).catch((err) => {
      console.error("[TagPicker]", err);
      setError(t("tag.errorLoad"));
    });
  }, [t]);

  // Foco automático al abrir.
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
      setQuery("");
      setHighlightIdx(0);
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

  const { results, hasExact } = (() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { results: tags as (Tag | { __create: true; name: string })[], hasExact: false };
    }
    const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD, ignoreLocation: true });
    const matches = fuse.search(q);
    const exact = tags.find((t) => t.name.toLowerCase() === q);
    let list: (Tag | { __create: true; name: string })[];
    if (exact) {
      // Exact match arriba + pre-seleccionado; el resto sigue orden fuzzy.
      const rest = matches
        .map((m) => m.item)
        .filter((t) => t.id !== exact.id);
      list = [exact, ...rest];
    } else {
      const items = matches.map((m) => m.item);
      list = items.length === 0 ? [{ __create: true, name: q }] : [...items, { __create: true, name: q }];
    }
    return {
      results: list,
      hasExact: !!exact,
    };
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
    const created = await api.createTag(name.trim());
    const next = new Set(currentTagIds);
    next.add(created.id);
    onChange([...next]);
    setTags((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
    setOpen(false);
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
      setHighlightIdx((i) => Math.min(i + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // G2: sin exact match, Enter crea el tag del query (equivalente a visible[0]).
      const item = hasExact ? visible[highlightIdx] : visible[0];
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
    <div ref={wrapRef} className="relative flex items-center gap-2">
      <button
        className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-secondary hover:bg-surface-hover ${FOCUS_RING}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        disabled={disabled}
      >
        <TagIcon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t("tag.button")}</span>
      </button>

      {/* Pills (R9) */}
      <div className="flex flex-wrap items-center gap-1">
        {selected.map((tag) => (
          <Badge key={tag.id} className="group">
            {tag.name}
            <button
              className={`hidden rounded text-ink-muted hover:text-danger group-hover:block focus-visible:block ${FOCUS_RING}`}
              onClick={() => removePill(tag.id)}
              aria-label={t("tag.remove").replace("{name}", tag.name)}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </Badge>
        ))}
      </div>

      {/* Dropdown */}
      {open && (
        <Popover className="absolute bottom-full left-0 z-10 mb-1 w-56 overflow-hidden">
          {error && <AlertBanner className="px-3 pt-2">{error}</AlertBanner>}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightIdx(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={t("tag.searchPlaceholder")}
            className="w-full border-b border-subtle bg-transparent px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
          />
          <ul className="max-h-40 overflow-y-auto py-1 text-sm">
            {visible.length === 0 && (
              <li className="px-3 py-2 text-ink-muted">{t("common.noResults")}</li>
            )}
            {visible.map((item, i) => {
              const isCreate = "__create" in item && item.__create;
              const name = isCreate ? t("tag.create").replace("{name}", item.name) : (item as Tag).name;
              const exact = !isCreate && query.trim().toLowerCase() === (item as Tag).name.toLowerCase();
              const isSelected = currentTagIds.has((item as Tag).id ?? "");
              return (
                <li key={isCreate ? `create-${item.name}` : (item as Tag).id}>
                  <button
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-ink-primary ${FOCUS_RING} ${
                      i === highlightIdx ? "bg-surface-hover" : ""
                    } ${exact ? "font-semibold" : ""}`}
                    onClick={() => {
                      if (isCreate) void createTag(item.name);
                      else toggleTag(item as Tag);
                    }}
                  >
                    {isSelected ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                    ) : (
                      <Dot className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                    )}
                    {name}
                  </button>
                </li>
              );
            })}
          </ul>
        </Popover>
      )}
    </div>
  );
}
