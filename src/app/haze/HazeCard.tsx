"use client";

import { useEffect, useRef } from "react";
import { Check, Maximize2, Paperclip, Trash2, X } from "lucide-react";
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

function stripMarkdownSyntax(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/gm, "• ")
    .replace(/^[-*+]\s+/gm, "• ")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function splitTitleAndBody(content: string): { title: string; body: string } {
  const lines = content.split(/\r?\n/);
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: "", body: "" };
  const title = stripMarkdownSyntax(lines[firstIdx]);
  const body = stripMarkdownSyntax(lines.slice(firstIdx + 1).join("\n"));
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
  const justTappedRef = useRef(false);
  useEffect(() => {
    if (!touchHovered) {
      justTappedRef.current = false;
    }
  }, [touchHovered]);
  const showCheckbox = selected || hasSelection || touchHovered;
  const showActions = touchHovered || fullscreen;
  const shortNoteLines = body.split("\n").filter((l) => l.trim().length > 0).length;
  const isShortNote =
    !haze.previewImageUrl &&
    title.length <= 72 &&
    body.length <= 80 &&
    shortNoteLines <= 2;

  return (
    <div className="break-inside-avoid pt-2.5 pb-1 md:pt-3.5">
      <div
        data-haze-id={haze.id}
        role="button"
        tabIndex={0}
        className={`group relative flex cursor-pointer touch-manipulation flex-col rounded-xl border bg-surface px-4 pb-4 pt-5 shadow-sm transition-all duration-200 [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-md ${FOCUS_RING} ${
          selected
            ? "border-accent ring-2 ring-accent/30"
            : touchHovered
              ? "border-accent/50 shadow-md"
              : "border-subtle [@media(hover:hover)]:hover:border-default"
        } ${fullscreen ? "border-accent ring-2 ring-accent" : ""}`}
      onPointerDown={(e) => {
        lastPointerTouchRef.current = e.pointerType === "touch";
      }}
      onClick={() => {
        if (
          lastPointerTouchRef.current &&
          !touchHovered &&
          !justTappedRef.current &&
          !hasSelection
        ) {
          justTappedRef.current = true;
          onTouchHover?.();
          return;
        }
        onOpen(haze.id);
      }}
      onDoubleClick={() => {
        onOpen(haze.id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(haze.id);
        }
      }}
    >
      <div
        className={`absolute -top-3 right-2.5 z-10 flex items-center gap-1 rounded-full border px-1.5 py-0.5 transition-all duration-150 ${
          showActions
            ? "border-subtle bg-surface shadow-sm opacity-100"
            : showCheckbox
              ? "border-transparent bg-transparent opacity-100"
              : "pointer-events-none border-subtle bg-surface shadow-sm opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
        }`}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <label
          className="relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-surface-hover"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(haze.id)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`Seleccionar haze ${haze.id}`}
            className={`peer h-4 w-4 cursor-pointer appearance-none rounded-[5px] border border-default bg-surface-subtle transition-colors duration-150 hover:border-accent/60 checked:border-accent checked:bg-accent ${
              showCheckbox
                ? "opacity-100"
                : "opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            } ${FOCUS_RING}`}
          />
          <Check
            className="pointer-events-none absolute h-2.5 w-2.5 stroke-[3] text-text-inverse opacity-0 transition-opacity duration-150 peer-checked:opacity-100"
            aria-hidden="true"
          />
        </label>

        <div
          data-testid="haze-card-actions"
          className={`flex items-center gap-0.5 transition-opacity duration-150 ${
            showActions
              ? "opacity-100"
              : "pointer-events-none opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
          }`}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("haze.delete")}
            title={t("haze.delete")}
            className={`transition-opacity hover:text-danger ${
              touchHovered
                ? "opacity-100"
                : "opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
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
            variant="ghost"
            size="xs"
            disabled={haze.contentMdx.trim().length === 0}
            className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-accent-soft hover:text-accent-ink"
            onClick={(e) => {
              e.stopPropagation();
              onGround(haze.id);
            }}
          >
            {t("haze.ground")}
          </Button>
        </div>
      </div>

      {haze.previewImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={haze.previewImageUrl}
          alt=""
          className="-mx-4 -mt-5 mb-3 h-36 w-[calc(100%+2rem)] max-w-none rounded-t-[11px] object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        {title ? (
          <p
            className={`text-ink-primary ${
              isShortNote
                ? "text-[15px] font-medium leading-snug"
                : "truncate text-sm font-semibold"
            }`}
          >
            {title}
          </p>
        ) : (
          <p className="text-sm italic text-ink-muted">{t("cmd.untitled")}</p>
        )}
        {body && (
          <p
            className={`mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-ink-secondary ${
              isShortNote ? "text-[13px]" : "line-clamp-6 text-xs"
            }`}
          >
            {body}
          </p>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 pt-1">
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
    </div>
  );
}
