"use client";

import type { Haze } from "@/lib/api";

/**
 * HazeCard — card de Overview (haze-view.md §R18–R19).
 * - min-height 200px, line-clamp del contenido.
 * - Checkbox: toggle de selección sin propagar el click.
 * - Click en la card (fuera del checkbox) → abrir Capture con el haze (R19, R29).
 */
type Props = {
  haze: Haze;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onOpen: (id: string) => void;
};

export default function HazeCard({ haze, selected, onToggleSelect, onOpen }: Props) {
  return (
    <div
      data-haze-id={haze.id}
      className={`flex min-h-[200px] cursor-pointer flex-col rounded-lg border bg-white p-3 transition dark:bg-neutral-900 ${
        selected
          ? "border-neutral-900 dark:border-white"
          : "border-neutral-200 hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-600"
      }`}
      onClick={() => onOpen(haze.id)}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(haze.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Seleccionar haze ${haze.id}`}
          className="mt-1 h-4 w-4"
        />
        <p className="line-clamp-6 flex-1 whitespace-pre-wrap break-words text-sm text-neutral-800 dark:text-neutral-100">
          {haze.contentMdx}
        </p>
      </div>
      <div className="mt-auto flex items-center justify-between pt-3">
        <div className="flex flex-wrap gap-1">
          {haze.tags.map((t) => (
            <span
              key={t.id}
              className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
            >
              {t.name}
            </span>
          ))}
        </div>
        <time className="text-[10px] text-neutral-400" dateTime={haze.createdAt}>
          {new Date(haze.createdAt).toLocaleDateString()}
        </time>
      </div>
    </div>
  );
}
