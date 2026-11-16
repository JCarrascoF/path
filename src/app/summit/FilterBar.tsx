"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type SavedView, type SummitOrder, type Tag } from "@/lib/api";

export type BoardCriteria = {
  text: string;
  tagIds: string[];
  order: SummitOrder;
  includeArchived: boolean;
};

/**
 * Barra de filtros, vistas guardadas y orden del tablero
 * (docs/summit/spec/filtering.md §1–§3). No guarda estado propio de criterios:
 * los recibe resueltos desde la URL y los cambios vuelven por `onChange`.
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
  const [tags, setTags] = useState<Tag[]>([]);
  const [views, setViews] = useState<SavedView[]>([]);
  const [viewName, setViewName] = useState("");
  const [selectedView, setSelectedView] = useState("");
  const [textDraft, setTextDraft] = useState(criteria.text);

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

  // El texto se aplica con retardo para no reescribir la URL en cada tecla.
  useEffect(() => {
    if (textDraft === criteria.text) return;
    const id = setTimeout(() => onChange({ text: textDraft }), 250);
    return () => clearTimeout(id);
  }, [textDraft, criteria.text, onChange]);

  const toggleTag = (tagId: string) => {
    const tagIds = criteria.tagIds.includes(tagId)
      ? criteria.tagIds.filter((id) => id !== tagId)
      : [...criteria.tagIds, tagId];
    onChange({ tagIds });
  };

  const saveView = async () => {
    const name = viewName.trim();
    if (!name) return; // R11: un nombre vacío no se guarda.
    await api.createSavedView(name, criteria);
    setViewName("");
    await reload();
  };

  const deleteView = async (id: string) => {
    await api.deleteSavedView(id);
    setSelectedView("");
    await reload();
  };

  return (
    <div
      role="region"
      aria-label="Filtros del tablero"
      className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-gray-200 dark:border-gray-800"
    >
      <input
        value={textDraft}
        aria-label="Filtrar por texto"
        placeholder="Buscar en título y descripción"
        onChange={(e) => setTextDraft(e.target.value)}
        className="w-56 text-xs rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
      />

      {tags.map((tag) => (
        <button
          key={tag.id}
          type="button"
          aria-label={`Filtrar por tag ${tag.name}`}
          aria-pressed={criteria.tagIds.includes(tag.id)}
          onClick={() => toggleTag(tag.id)}
          className={`text-xs px-2 py-1 rounded border ${
            criteria.tagIds.includes(tag.id)
              ? "border-blue-500 text-blue-700 dark:text-blue-400"
              : "border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300"
          }`}
        >
          {tag.name}
        </button>
      ))}

      <span className="flex items-center gap-1 ml-auto">
        <select
          aria-label="Orden de las cards"
          value={criteria.order}
          onChange={(e) => onChange({ order: e.target.value as SummitOrder })}
          className="text-xs rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
        >
          <option value="manual">Manual</option>
          <option value="dueDate">Fecha límite</option>
          <option value="priority">Prioridad</option>
        </select>
        <select
          aria-label="Vistas guardadas"
          value={selectedView}
          onChange={(e) => {
            const view = views.find((v) => v.id === e.target.value);
            setSelectedView(e.target.value);
            if (view) onApplyView(view.criteria);
          }}
          className="text-xs rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
        >
          <option value="">Vistas guardadas…</option>
          {views.map((view) => (
            <option key={view.id} value={view.id}>
              {view.name}
            </option>
          ))}
        </select>
        <input
          value={viewName}
          aria-label="Nombre de la vista"
          placeholder="Nombre"
          onChange={(e) => setViewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void saveView();
          }}
          className="w-28 text-xs rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
        />
        <button
          type="button"
          onClick={() => void saveView()}
          className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          Crear vista
        </button>
        {selectedView && (
          <button
            type="button"
            onClick={() => void deleteView(selectedView)}
            className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-700 text-red-600 dark:text-red-400"
          >
            Borrar vista
          </button>
        )}
      </span>
    </div>
  );
}
