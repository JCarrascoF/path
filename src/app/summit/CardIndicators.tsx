"use client";

import { Calendar, FileText, MessageSquare, Paperclip } from "lucide-react";
import type { SummitCard } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  DEFAULT_SUMMIT_CARD_PREFS,
  type SummitCardDisplayPrefs,
} from "@/lib/summitPrefs";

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
 * Indicadores de la card en el tablero (card-detail.md R11): documento origen,
 * adjuntos, comentarios y fecha límite (marcada como vencida si ya pasó).
 * La prioridad se representa en el borde izquierdo de la card.
 */
export default function CardIndicators({
  card,
  prefs = DEFAULT_SUMMIT_CARD_PREFS,
}: {
  card: SummitCard;
  prefs?: SummitCardDisplayPrefs;
}) {
  const { t } = useI18n();
  const hasComments = prefs.comments && (card.commentsCount ?? 0) > 0;
  const hasAttachments = prefs.attachments && (card.attachmentsCount ?? 0) > 0;
  const hasSourceDoc = prefs.sourceDoc && Boolean(card.sourceDocumentId);
  const showDueDate = prefs.dueDate && Boolean(card.dueDate);
  if (!showDueDate && !hasComments && !hasAttachments && !hasSourceDoc) return null;

  const overdue = showDueDate && card.dueDate ? isOverdue(card.dueDate) : false;

  return (
    <span className="flex shrink-0 items-center gap-2 text-[11px] text-ink-muted">
      {hasSourceDoc && (
        <span title={t("summit.sourceDocLinked")} aria-label={t("summit.sourceDoc")}>
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
      {hasAttachments && (
        <span
          data-testid="card-attachments-indicator"
          title={t("attachments.count").replace("{count}", String(card.attachmentsCount))}
          aria-label={t("attachments.count").replace("{count}", String(card.attachmentsCount))}
          className="inline-flex items-center gap-0.5 tabular-nums"
        >
          <Paperclip className="h-3 w-3" aria-hidden="true" />
          <span>{card.attachmentsCount}</span>
        </span>
      )}
      {hasComments && (
        <span
          title={t("summit.commentsCount").replace("{count}", String(card.commentsCount))}
          aria-label={t("summit.commentsCount").replace("{count}", String(card.commentsCount))}
          className="inline-flex items-center gap-0.5 tabular-nums"
        >
          <MessageSquare className="h-3 w-3" aria-hidden="true" />
          <span>{card.commentsCount}</span>
        </span>
      )}
      {showDueDate && card.dueDate && (
        <span
          title={overdue ? "Vencida" : "Fecha límite"}
          data-overdue={overdue ? "true" : undefined}
          className={`inline-flex items-center gap-1 tabular-nums ${
            overdue
              ? "font-semibold text-danger"
              : "text-ink-muted"
          }`}
        >
          <Calendar className="h-3 w-3" aria-hidden="true" />
          <span>
            {formatDue(card.dueDate)}
            {overdue && <span className="ml-1">vencida</span>}
          </span>
        </span>
      )}
    </span>
  );
}
