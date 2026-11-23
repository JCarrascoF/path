"use client";

import { useLexicalNodeRemove, type JsxEditorProps } from "@mdxeditor/editor";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api, type SummitCardWithColumn } from "@/lib/api";
import { FOCUS_RING } from "./ui/Button";
import { useI18n } from "@/lib/i18n";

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
  const { t } = useI18n();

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
        className="inline-flex items-center gap-2 rounded-md border border-dashed border-default px-2 py-1 text-xs text-ink-muted"
      >
        {t("ground.taskDeleted")}
        <button
          type="button"
          contentEditable={false}
          onClick={removeNode}
          aria-label={t("ground.removeTaskBlock")}
          className={`rounded text-ink-muted hover:text-danger ${FOCUS_RING}`}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </span>
    );
  }

  if (!card) {
    return (
      <span className="text-xs text-ink-muted" data-task-loading="true">
        {t("ground.loadingTasks")}
      </span>
    );
  }

  const priorityLabel =
    card.priority === "low"
      ? t("summit.priority.low")
      : card.priority === "medium"
        ? t("summit.priority.medium")
        : card.priority === "high"
          ? t("summit.priority.high")
          : null;

  return (
    <span
      data-task-card={card.id}
      className="inline-flex flex-wrap items-center gap-2 rounded-md border border-subtle bg-surface-subtle px-2 py-1 text-xs"
    >
      <a
        href={`/summit/card/${card.id}`}
        className={`rounded font-medium text-ink-primary hover:underline ${FOCUS_RING}`}
      >
        {card.title || t("summit.cardUntitled")}
      </a>
      <span className="text-ink-muted">{card.column.name}</span>
      {priorityLabel && <span className="text-ink-muted">{priorityLabel}</span>}
      {card.dueDate && (
        <span className="text-ink-muted">
          {new Date(card.dueDate).toISOString().slice(0, 10)}
        </span>
      )}
      <button
        type="button"
        contentEditable={false}
        onClick={removeNode}
        aria-label={t("ground.removeTaskBlock")}
        className={`rounded text-ink-muted hover:text-danger ${FOCUS_RING}`}
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}
