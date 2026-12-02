"use client";

import { useRef } from "react";
import { Maximize2, Paperclip, Trash2, X } from "lucide-react";
import type { Haze } from "@/lib/api";
import { useI18n, type Locale } from "@/lib/i18n";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

function formatRelativeDate(iso: string, locale: Locale): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffSec = Math.round(diffMs / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale === "en" ? "en" : "es", {
    numeric: "auto",
  });
  if (Math.abs(diffSec) < 60) return rtf.format(-diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(-diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return rtf.format(-diffHr, "hour");
  const diffDay = Math.round(diffHr / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(-diffDay, "day");
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-ES");
}

function splitTitleAndBody(content: string): { title: string; body: string } {
  const lines = content.split(/\r?\n/);
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: "", body: "" };
  const title = lines[firstIdx].replace(/^#+\s*/, "").trim();
  const body = lines
    .slice(firstIdx + 1)
    .join("\n")
    .trim();
  return { title, body };
}

/**
 * HazeCard — tarjeta individual del grid en Haze Overview (overview.md §1, R11).
 */
type Props = {
  haze: Haze;
  selected: boolean;
  hasSelection?: boolean;
  touchHovered?: boolean;
  fullscreen: boolean;
  onToggleSelect: (id: string) => void;
  onTouchHover?: () => void;
  onOpen: (id: string) => void;
  onGround: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleFullscreen: (id: string) => void;
};

export default function HazeCard({
  haze,
  selected,
  hasSelection = false,
  touchHovered = false,
  fullscreen,
  onToggleSelect,
  onTouchHover,
  onOpen,
  onGround,
  onDelete,
  onToggleFullscreen,
}: Props) {
  const { locale, t } = useI18n();
  const { title, body } = splitTitleAndBody(haze.contentMdx);
  const lastPointerTouchRef = useRef(false);
  const showCheckbox = selected || hasSelection || touchHovered;

  return (
    <div
      data-haze-id={haze.id}
      role="button"
      tabIndex={0}
      className={`group flex min-h-[120px] md:min-h-[200px] cursor-pointer flex-col rounded-xl border bg-surface p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${FOCUS_RING} ${
        selected
          ? "border-accent ring-2 ring-accent/30"
          : "border-subtle hover:border-default"
      } ${fullscreen ? "border-accent ring-2 ring-accent" : ""}`}
      onPointerDown={(e) => {
        lastPointerTouchRef.current = e.pointerType === "touch";
      }}
      onClick={() => {
        if (lastPointerTouchRef.current && !touchHovered && !hasSelection) {
          onTouchHover?.();
          return;
        }
        onOpen(haze.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(haze.id);
        }
      }}
    >
      <div className="flex items-start">
        <div
          className={`shrink-0 overflow-hidden transition-all duration-150 ${
            showCheckbox
              ? "mr-2 w-4"
              : "mr-0 w-0 group-hover:mr-2 group-hover:w-4 group-focus-within:mr-2 group-focus-within:w-4"
          }`}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(haze.id)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`Seleccionar haze ${haze.id}`}
            className={`mt-1 h-4 w-4 rounded accent-blue-600 transition-opacity duration-150 ${
              showCheckbox
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            } ${FOCUS_RING}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          {title ? (
            <p className="truncate text-sm font-semibold text-ink-primary">
              {title}
            </p>
          ) : (
            <p className="text-sm italic text-ink-muted">{t("cmd.untitled")}</p>
          )}
          {body && (
            <p className="mt-1 line-clamp-3 md:line-clamp-5 whitespace-pre-wrap break-words text-xs text-ink-secondary">
              {body}
            </p>
          )}
          {haze.previewImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={haze.previewImageUrl}
              alt=""
              className="mt-2 h-14 w-full rounded-md border border-subtle object-cover"
            />
          )}
        </div>
        <div className="flex items-center gap-1" onKeyDown={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("haze.delete")}
            title={t("haze.delete")}
            className={`transition-opacity hover:text-danger ${
              touchHovered
                ? "opacity-100"
                : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            }`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(haze.id);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={fullscreen ? t("haze.exitFullscreen") : t("haze.fullscreen")}
            aria-pressed={fullscreen}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFullscreen(haze.id);
            }}
          >
            {fullscreen ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={haze.contentMdx.trim().length === 0}
            onClick={(e) => {
              e.stopPropagation();
              onGround(haze.id);
            }}
          >
            {t("haze.ground")}
          </Button>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-subtle pt-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {haze.tags.map((tItem) => (
            <Badge key={tItem.id} variant="accent">{tItem.name}</Badge>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {(haze.attachmentsCount ?? 0) > 0 && (
            <span
              data-testid="haze-card-attachments"
              title={t("attachments.count").replace("{count}", String(haze.attachmentsCount))}
              aria-label={t("attachments.count").replace("{count}", String(haze.attachmentsCount))}
              className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted"
            >
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              <span>{haze.attachmentsCount}</span>
            </span>
          )}
          <time
            className="text-[11px] text-ink-muted"
            dateTime={haze.createdAt}
            title={new Date(haze.createdAt).toLocaleString(
              locale === "en" ? "en-US" : "es-ES"
            )}
          >
            {formatRelativeDate(haze.createdAt, locale)}
          </time>
        </div>
      </div>
    </div>
  );
}
