"use client";

import { useEffect, useState } from "react";
import { api, type DocTask } from "@/lib/api";

/**
 * Lista derivada de tareas del documento (docs/ground/spec/doc-tasks.md §1).
 *
 * Solo lectura: Ground no guarda ni copia estado de tareas, lo lee de Summit en
 * cada carga (R1, X2). Las archivadas van al final, atenuadas y marcadas (R2);
 * las cards citadas en el texto siguen en la lista con la marca "en el texto"
 * (R3).
 */
export default function DocTasks({
  docId,
  contentMdx,
  refreshKey,
  onCreateTask,
  onInsertTask,
}: {
  docId: string;
  contentMdx: string;
  /** Cambia cuando se crea una tarea para recargar la lista sin navegar (R8). */
  refreshKey: number;
  /** Crea una card con el texto seleccionado en el editor (R6). */
  onCreateTask: (selectedText: string) => void;
  /** Inserta un `<Task>` en el texto creando la card (R10). */
  onInsertTask: (selectedText: string) => void;
}) {
  const [tasks, setTasks] = useState<DocTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTasks(null);
    setError(null);
    api
      .getDocTasks(docId)
      .then((list) => {
        if (!cancelled) setTasks(list);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "No se pudo cargar");
      });
    return () => {
      cancelled = true;
    };
  }, [docId, refreshKey]);

  return (
    <section
      aria-label="Tareas del documento"
      className="shrink-0 border-t border-neutral-200 px-4 py-2 dark:border-neutral-800"
    >
      <div className="mb-1 flex items-center gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
          Tareas
        </h2>
        <button
          type="button"
          // `preventDefault` conserva el foco y la selección del editor (R8).
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onCreateTask(window.getSelection()?.toString() ?? "")}
          className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Crear tarea
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsertTask(window.getSelection()?.toString() ?? "")}
          className="text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Insertar tarea
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {!error && tasks === null && (
        <p className="text-xs text-neutral-500">Cargando tareas…</p>
      )}

      {tasks !== null && tasks.length === 0 && (
        <p className="text-xs text-neutral-500">
          Este documento todavía no tiene tareas.
        </p>
      )}

      {tasks !== null && tasks.length > 0 && (
        <ul aria-label="Tareas" className="max-h-40 space-y-1 overflow-y-auto">
          {tasks.map((task) => {
            const cited = contentMdx.includes(`cardId="${task.id}"`);
            return (
              <li
                key={task.id}
                data-archived={task.archived ? "true" : undefined}
                className={`flex items-center gap-2 text-sm ${
                  task.archived ? "opacity-60" : ""
                }`}
              >
                <a
                  href={`/summit/card/${task.id}`}
                  className="flex-1 truncate text-neutral-800 hover:underline dark:text-neutral-200"
                >
                  {task.title || (
                    <span className="text-neutral-400">Sin título</span>
                  )}
                </a>
                <span className="text-xs text-neutral-500">{task.column.name}</span>
                {cited && (
                  <span className="text-[10px] uppercase tracking-wide text-neutral-400">
                    en el texto
                  </span>
                )}
                {task.archived && (
                  <span className="text-[10px] uppercase tracking-wide text-neutral-500">
                    archivada
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
