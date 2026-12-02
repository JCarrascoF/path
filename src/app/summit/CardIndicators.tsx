"use client";

import { FileText, MessageSquare, Paperclip } from "lucide-react";
import type { SummitCard } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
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
  const { t } = useI18n();
  const priorityColor = card.priority ? PRIORITY_COLORS[card.priority] : null;
  const priorityLabel =
    card.priority === "low"
      ? t("summit.priority.low")
      : card.priority === "medium"
        ? t("summit.priority.medium")
        : card.priority === "high"
          ? t("summit.priority.high")
          : null;
  const priority = priorityColor && priorityLabel ? { color: priorityColor, label: priorityLabel } : null;
  const hasComments = (card.commentsCount ?? 0) > 0;
  const hasAttachments = (card.attachmentsCount ?? 0) > 0;
  const hasSourceDoc = Boolean(card.sourceDocumentId);
  if (!priority && !card.dueDate && !hasComments && !hasAttachments && !hasSourceDoc) return null;

  const overdue = card.dueDate ? isOverdue(card.dueDate) : false;

  return (
    <span className="flex items-center gap-1.5 shrink-0">
      {hasSourceDoc && (
        <span title={t("summit.sourceDocLinked")} aria-label={t("summit.sourceDoc")}>
          <FileText className="h-3 w-3 text-ink-muted" aria-hidden="true" />
        </span>
      )}
      {hasAttachments && (
        <span
          data-testid="card-attachments-indicator"
          title={t("attachments.count").replace("{count}", String(card.attachmentsCount))}
          aria-label={t("attachments.count").replace("{count}", String(card.attachmentsCount))}
          className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted"
        >
          <Paperclip className="h-3 w-3" aria-hidden="true" />
          <span>{card.attachmentsCount}</span>
        </span>
      )}
      {hasComments && (
        <span
          title={t("summit.commentsCount").replace("{count}", String(card.commentsCount))}
          aria-label={t("summit.commentsCount").replace("{count}", String(card.commentsCount))}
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
