"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Haze, type Project } from "@/lib/api";
import Fuse from "fuse.js";

/**
 * ProjectPicker — modal fuzzy de proyectos (haze-view.md §R13–R15).
 * Mismo mecanismo que TagPicker (R7). Solo 1 selección.
 * "Create 'X' project" siempre disponible; si X coincide case-insensitive con
 * un proyecto existente, se usa el existente (R15).
 */
type Props = {
  haze: Haze;
  onClose: () => void;
  onGrounded: () => void;
};

const FUZZY_THRESHOLD = 0.6;

export default function ProjectPicker({ haze, onClose, onGrounded }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createName, setCreateName] = useState<string | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getProjects().then(setProjects).catch(console.error);
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Cerrar con Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = query.trim().toLowerCase();
  const exact = q ? projects.find((p) => p.name.toLowerCase() === q) : undefined;
  const fuse = new Fuse(projects, { keys: ["name"], threshold: FUZZY_THRESHOLD, ignoreLocation: true });
  const matches = q ? fuse.search(q) : projects.map((p) => ({ item: p, score: 0 }));
  const matched: Project[] = q ? matches.map((m) => m.item) : projects;

  // Lista ordenada: exact match arriba, luego fuzzy; "Create" siempre al final.
  // El nombre de "Create" usa el query original (sin lowercase) para que el
  // proyecto se cree con el case que el usuario escribió.
  type Item = { kind: "existing"; project: Project } | { kind: "create"; name: string };
  const items: Item[] = [
    ...(matched as Project[]).map((p) => ({ kind: "existing" as const, project: p })),
    ...(query.trim() ? [{ kind: "create" as const, name: query.trim() }] : []),
  ];

  const selectExisting = (p: Project) => {
    setSelectedId(p.id);
    setCreateName(null);
  };

  const selectCreate = (name: string) => {
    // Si coincide case-insensitive con un proyecto existente, usar el existente (R15).
    const existing = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      selectExisting(existing);
    } else {
      setCreateName(name);
      setSelectedId(null);
    }
  };

  const confirm = async () => {
    setSubmitting(true);
    try {
      if (createName) {
        await api.groundHaze(haze.id, { projectName: createName });
      } else if (selectedId) {
        await api.groundHaze(haze.id, { projectId: selectedId });
      } else {
        return;
      }
      onGrounded();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  const selected = createName ? `Create '${createName}' project` : projects.find((p) => p.id === selectedId)?.name;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[highlightIdx];
      if (!item) return;
      if (item.kind === "existing") selectExisting(item.project);
      else selectCreate(item.name);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center bg-black/30 pt-32" onClick={onClose}>
      <div
        className="w-[28rem] overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg dark:border-neutral-700 dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(0);
            setSelectedId(null);
            setCreateName(null);
          }}
          onKeyDown={onKeyDown}
          placeholder="Buscar o crear proyecto…"
          aria-label="Buscar proyecto"
          className="w-full border-b border-neutral-200 bg-transparent px-4 py-3 text-sm outline-none dark:border-neutral-700 dark:text-neutral-100"
        />
        <ul className="max-h-64 overflow-y-auto py-1 text-sm" data-testid="project-picker-list">
          {items.length === 0 && (
            <li className="px-4 py-3 text-neutral-400">Sin proyectos</li>
          )}
          {items.map((item, i) => {
            const isCreate = item.kind === "create";
            const label = isCreate ? `Create '${item.name}' project` : item.project.name;
            const isSelected =
              isCreate ? createName === item.name : selectedId === item.project.id;
            const isExact = !isCreate && q === item.project.name.toLowerCase();
            return (
              <li key={isCreate ? `create-${item.name}` : item.project.id}>
                <button
                  className={`flex w-full items-center gap-2 px-4 py-2 text-left ${
                    i === highlightIdx ? "bg-neutral-100 dark:bg-neutral-800" : ""
                  } ${isSelected ? "font-semibold" : ""} ${isExact ? "font-semibold" : ""}`}
                  onClick={() => (isCreate ? selectCreate(item.name) : selectExisting(item.project))}
                >
                  <span>{isSelected ? "✓" : "•"}</span>
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 dark:border-neutral-700">
          <span className="text-xs text-neutral-500">
            {selected ? `Selected: ${selected}` : "Selecciona un proyecto"}
          </span>
          <div className="flex items-center gap-2">
            <button
              className="text-xs text-neutral-500 hover:underline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancelar
            </button>
            <button
              className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              onClick={() => void confirm()}
              disabled={!selected || submitting}
            >
              {submitting ? "Grounding…" : "Confirm"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
