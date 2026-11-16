"use client";

import { useLexicalNodeRemove, type JsxEditorProps } from "@mdxeditor/editor";
import { useEffect, useState } from "react";
import { api, type SummitCardWithColumn } from "@/lib/api";

const PRIORITY_LABELS = { low: "Baja", medium: "Media", high: "Alta" } as const;

/**
 * Bloque `<Task cardId="…">` del documento
 * (docs/ground/spec/doc-tasks.md §3, mdx-editor.md §2).
 *
 * El MDX guarda solo `cardId`: título, columna, prioridad y vencimiento se leen
 * de la card real en el render (R9, X5). Si la card ya no existe, el bloque
 * muestra un estado explícito sin romper el documento (R11).
 */
export default function TaskNode({ mdastNode }: JsxEditorProps) {
  const attr = mdastNode.attributes?.find(
    (a) => a.type === "mdxJsxAttribute" && a.name === "cardId"
  );
  const cardId =
    attr && "value" in attr && typeof attr.value === "string" ? attr.value : "";
  const [card, setCard] = useState<SummitCardWithColumn | null>(null);
  const [missing, setMissing] = useState(false);
  const removeNode = useLexicalNodeRemove();

  useEffect(() => {
    let cancelled = false;
    setMissing(false);
    api
      .getCard(cardId)
      .then((c) => {
        if (!cancelled) setCard(c);
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [cardId]);

  if (missing) {
    return (
      <span
        data-task-missing="true"
        className="inline-flex items-center gap-2 rounded border border-dashed border-neutral-300 px-2 py-1 text-xs text-neutral-500 dark:border-neutral-700"
      >
        tarea eliminada
        <button
          type="button"
          contentEditable={false}
          onClick={removeNode}
          aria-label="Quitar bloque de tarea"
          className="text-neutral-400 hover:text-red-600"
        >
          ×
        </button>
      </span>
    );
  }

  if (!card) {
    return (
      <span className="text-xs text-neutral-400" data-task-loading="true">
        cargando tarea…
      </span>
    );
  }

  return (
    <span
      data-task-card={card.id}
      className="inline-flex flex-wrap items-center gap-2 rounded border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs dark:border-neutral-800 dark:bg-neutral-900"
    >
      <a
        href={`/summit/card/${card.id}`}
        className="font-medium text-neutral-800 hover:underline dark:text-neutral-200"
      >
        {card.title || "Sin título"}
      </a>
      <span className="text-neutral-500">{card.column.name}</span>
      {card.priority && (
        <span className="text-neutral-500">{PRIORITY_LABELS[card.priority]}</span>
      )}
      {card.dueDate && (
        <span className="text-neutral-500">
          {new Date(card.dueDate).toISOString().slice(0, 10)}
        </span>
      )}
      <button
        type="button"
        contentEditable={false}
        onClick={removeNode}
        aria-label="Quitar bloque de tarea"
        className="text-neutral-400 hover:text-red-600"
      >
        ×
      </button>
    </span>
  );
}
