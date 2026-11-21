"use client";

import { FileText, MessageSquare } from "lucide-react";
import type { SummitCard } from "@/lib/api";

const PRIORITY_STYLES: Record<string, { color: string; label: string }> = {
  low: { color: "bg-emerald-500", label: "Prioridad baja" },
  medium: { color: "bg-amber-500", label: "Prioridad media" },
  high: { color: "bg-red-500", label: "Prioridad alta" },
};

/** `true` si la fecha límite es anterior a hoy (comparación por día). */
function isOverdue(iso: string): boolean {
  const due = new Date(iso);
  const today = new Date();
  const dueDay = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const todayDay = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return dueDay < todayDay;
}

function formatDue(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Indicadores de la card en el tablero (card-detail.md R11): punto de color por
 * prioridad y fecha límite, marcada como vencida si ya pasó.
 */
export default function CardIndicators({ card }: { card: SummitCard }) {
  const priority = card.priority ? PRIORITY_STYLES[card.priority] : null;
  const hasComments = (card.commentsCount ?? 0) > 0;
  const hasSourceDoc = Boolean(card.sourceDocumentId);
  if (!priority && !card.dueDate && !hasComments && !hasSourceDoc) return null;

  const overdue = card.dueDate ? isOverdue(card.dueDate) : false;

  return (
    <span className="flex items-center gap-1.5 shrink-0">
      {hasSourceDoc && (
        <span title="Documento de origen vinculado" aria-label="Documento de origen">
          <FileText className="h-3 w-3 text-ink-muted" aria-hidden="true" />
        </span>
      )}
      {hasComments && (
        <span
          title={`${card.commentsCount} comentario(s)`}
          aria-label={`${card.commentsCount} comentario(s)`}
          className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted"
        >
          <MessageSquare className="h-3 w-3" aria-hidden="true" />
          <span>{card.commentsCount}</span>
        </span>
      )}
      {priority && (
        <span
          title={priority.label}
          aria-label={priority.label}
          data-priority={card.priority}
          className={`inline-block h-2 w-2 rounded-full ${priority.color}`}
        />
      )}
      {card.dueDate && (
        <span
          title={overdue ? "Vencida" : "Fecha límite"}
          data-overdue={overdue ? "true" : undefined}
          className={`text-[11px] ${
            overdue
              ? "font-medium text-danger"
              : "text-ink-muted"
          }`}
        >
          {formatDue(card.dueDate)}
          {overdue && <span className="ml-1">vencida</span>}
        </span>
      )}
    </span>
  );
}
