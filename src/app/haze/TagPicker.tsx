"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Haze, type HazeTag } from "@/lib/api";
import Fuse from "fuse.js";

/**
 * TagPicker — botón "tags" + dropdown fuzzy (haze-view.md §R6–R10).
 * Pills horizontales a la derecha del botón (R9).
 */
type Props = {
  haze: Haze | null;
  onTagsChange: (tagIds: string[]) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
};

const FUZZY_THRESHOLD = 0.6;
const MAX_RESULTS = 16;

export default function TagPicker({ haze, onTagsChange, open, setOpen }: Props) {
  const [tags, setTags] = useState<HazeTag[]>([]);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [creating, setCreating] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getTags().then(setTags).catch(console.error);
  }, []);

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

  const currentTagIds = new Set(haze?.tags.map((t) => t.id) ?? []);

  const { results, hasExact, canCreate } = (() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return { results: tags as (HazeTag | { __create: true; name: string })[], hasExact: false, canCreate: false };
    }
    const fuse = new Fuse(tags, { keys: ["name"], threshold: FUZZY_THRESHOLD, ignoreLocation: true });
    const matches = fuse.search(q);
    const exact = tags.find((t) => t.name.toLowerCase() === q);
    let list: (HazeTag | { __create: true; name: string })[];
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
      canCreate: !exact,
    };
  })();

  const visible = results.slice(0, MAX_RESULTS);

  const toggleTag = (tag: HazeTag) => {
    if (!haze) return;
    const next = new Set(currentTagIds);
    if (next.has(tag.id)) next.delete(tag.id);
    else next.add(tag.id);
    onTagsChange([...next]);
  };

  const createTag = async (name: string) => {
    if (!haze || !name.trim()) return;
    const created = await api.createTag(name.trim());
    const next = new Set(currentTagIds);
    next.add(created.id);
    onTagsChange([...next]);
    setTags((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
    setOpen(false);
  };

  const removePill = (tagId: string) => {
    if (!haze) return;
    const next = new Set(currentTagIds);
    next.delete(tagId);
    onTagsChange([...next]);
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
        toggleTag(item as HazeTag);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative flex items-center gap-2">
      <button
        className="flex items-center gap-1 rounded px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span>🏷</span>
        <span>tags</span>
      </button>

      {/* Pills (R9) */}
      <div className="flex flex-wrap items-center gap-1">
        {(haze?.tags ?? []).map((t) => (
          <span
            key={t.id}
            className="group flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            {t.name}
            <button
              className="hidden text-neutral-400 hover:text-red-500 group-hover:block"
              onClick={() => removePill(t.id)}
              aria-label={`Quitar tag ${t.name}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute bottom-full left-0 z-10 mb-1 w-56 overflow-hidden rounded-md border border-neutral-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900">
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightIdx(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Buscar o crear tag…"
            className="w-full border-b border-neutral-200 bg-transparent px-3 py-2 text-sm outline-none dark:border-neutral-700 dark:text-neutral-100"
          />
          <ul className="max-h-40 overflow-y-auto py-1 text-sm">
            {visible.length === 0 && (
              <li className="px-3 py-2 text-neutral-400">Sin resultados</li>
            )}
            {visible.map((item, i) => {
              const isCreate = "__create" in item && item.__create;
              const name = isCreate ? `Create '${item.name}' tag` : (item as HazeTag).name;
              const exact = !isCreate && query.trim().toLowerCase() === (item as HazeTag).name.toLowerCase();
              return (
                <li key={isCreate ? `create-${item.name}` : (item as HazeTag).id}>
                  <button
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${
                      i === highlightIdx ? "bg-neutral-100 dark:bg-neutral-800" : ""
                    } ${exact ? "font-semibold" : ""}`}
                    onClick={() => {
                      if (isCreate) void createTag(item.name);
                      else toggleTag(item as HazeTag);
                    }}
                  >
                    <span className={currentTagIds.has((item as HazeTag).id ?? "") ? "text-green-600" : ""}>
                      {currentTagIds.has((item as HazeTag).id ?? "") ? "✓" : "•"}
                    </span>
                    {name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
