"use client";

import { useMemo, useState } from "react";
import { api, type Haze, type HazeTag } from "@/lib/api";

/**
 * BatchBar — barra bajo la topbar al seleccionar hazes (haze-view.md §R23–R26).
 * Muestra tags OR (R23), botón Merge (deshabilitado si < 2, R24/R26),
 * botón Ground (abre ProjectPicker inline).
 */
type Props = {
  selectedHazes: Haze[];
  orTags: string[];
  onClearSelection: () => void;
};

export default function BatchBar({ selectedHazes, orTags, onClearSelection }: Props) {
  const [groundOpen, setGroundOpen] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [projectName, setProjectName] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [grounding, setGrounding] = useState(false);

  const hazeIds = selectedHazes.map((h) => h.id);
  const canMerge = selectedHazes.length >= 2;

  const orTagNames = useMemo(() => {
    const map = new Map<string, string>();
    selectedHazes.forEach((h) => h.tags.forEach((t) => map.set(t.id, t.name)));
    return map;
  }, [selectedHazes]);

  const doMerge = async () => {
    setMerging(true);
    try {
      await api.mergeHazes(hazeIds);
      onClearSelection();
    } catch (e) {
      console.error(e);
    } finally {
      setMerging(false);
    }
  };

  const doGround = async () => {
    if (!projectName) return;
    setGrounding(true);
    try {
      await api.groundHazes(hazeIds, { projectName });
      onClearSelection();
    } catch (e) {
      console.error(e);
    } finally {
      setGrounding(false);
    }
  };

  return (
    <div className="border-b border-neutral-200 bg-neutral-100 px-4 py-2 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
            {selectedHazes.length} seleccionado(s)
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {orTags.slice(0, 5).map((id) => (
              <span key={id} className="rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-700 dark:text-neutral-300">
                {orTagNames.get(id) ?? id}
              </span>
            ))}
            {orTags.length > 5 && <span className="text-[10px] text-neutral-400">+{orTags.length - 5}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="text-xs text-neutral-500 hover:underline"
            onClick={onClearSelection}
          >
            clear selection
          </button>
          <button
            className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            onClick={() => void doMerge()}
            disabled={!canMerge || merging}
          >
            {merging ? "Merging…" : "Merge"}
          </button>
          <button
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900"
            onClick={() => setGroundOpen((v) => !v)}
            disabled={selectedHazes.length === 0 || grounding}
          >
            {grounding ? "Grounding…" : "Ground"}
          </button>
        </div>
      </div>

      {groundOpen && (
        <div className="mt-2 flex items-center gap-2">
          <input
            value={projectQuery}
            onChange={(e) => setProjectQuery(e.target.value)}
            placeholder="Nombre del proyecto…"
            className="flex-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            aria-label="Proyecto destino"
          />
          <button
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900"
            onClick={() => {
              setProjectName(projectQuery.trim() || null);
              if (projectQuery.trim()) void doGround();
            }}
            disabled={!projectQuery.trim() || grounding}
          >
            Confirm
          </button>
        </div>
      )}
    </div>
  );
}
