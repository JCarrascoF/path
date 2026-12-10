"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FolderInput, Maximize2, Paperclip, Sparkles, Trash2, X } from "lucide-react";
import type { Haze, HazeDesk } from "@/lib/api";
import { useAutoTagGlow } from "@/lib/autoTagGlow";
import { useI18n, type Locale } from "@/lib/i18n";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Popover } from "@/components/ui/Popover";
import {
  extractFirstExternalUrl,
  formatCleanUrl,
  isStandaloneUrl,
  unescapeMarkdown,
} from "@/lib/hazeLinkPreview";
import {
  buildHazeFooterBarBackground,
  buildHazeLBarBackground,
  getHazeColorBarTailHex,
  getTagColorDef,
} from "@/lib/tagColors";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";
import { hashHazeId, type DeskCardPosition } from "./overview/deskLayout";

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
  return unescapeMarkdown(text)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/gm, "• ")
    .replace(/^[-*+]\s+/gm, "• ")
    .replace(/^\s*(?:\||---+|\*\*\*+)\s*$/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function formatLineForPreview(line: string): string {
  const trimmed = line.trim();
  if (isStandaloneUrl(trimmed)) {
    return formatCleanUrl(trimmed).displayText;
  }
  return trimmed;
}

export function splitTitleAndBody(content: string): {
  title: string;
  body: string;
  titleIsUrl: boolean;
} {
  const lines = content.split(/\r?\n/);
  const firstIdx = lines.findIndex((l) => stripMarkdownSyntax(l).length > 0);
  if (firstIdx === -1) return { title: "", body: "", titleIsUrl: false };

  const rawFirst = stripMarkdownSyntax(lines[firstIdx]);
  const titleIsUrl = isStandaloneUrl(rawFirst);
  const title = titleIsUrl ? formatCleanUrl(rawFirst).displayText : rawFirst;
  const firstExtUrl = extractFirstExternalUrl(content);
  const firstExtDisplay = firstExtUrl ? formatCleanUrl(firstExtUrl).displayText : null;

  const restLines = lines
    .slice(firstIdx + 1)
    .map((l) => stripMarkdownSyntax(l))
    .filter((l) => l.length > 0)
    .filter((l) => {
      if (isStandaloneUrl(l)) {
        const clean = formatCleanUrl(l).displayText;
        if (titleIsUrl && clean === title) return false;
        if (firstExtDisplay && clean === firstExtDisplay) return false;
      }
      return true;
    })
    .map(formatLineForPreview);

  return { title, body: restLines.join("\n"), titleIsUrl };
}

/**
 * HazeCard — tarjeta individual del grid en Haze Overview (overview.md §1, R11).
 */
type Props = {
  haze: Haze;
  selected: boolean;
  hasSelection?: boolean;
  touchHovered?: boolean;
  dimmed?: boolean;
  fullscreen: boolean;
  deskPosition?: DeskCardPosition;
  maxDeskZ?: number;
  shuffleNonce?: number;
  onHeightChange?: (id: string, height: number) => void;
  onHoverChange?: (hovering: boolean) => void;
  onPressChange?: (pressing: boolean) => void;
  onDragHover?: (id: string, left: number, top: number) => void;
  onDragEnd?: (id: string, left: number, top: number) => void;
  onDeskDragStateChange?: (hazeId: string | null) => void;
  onDropToDesk?: (hazeId: string, deskId: string) => void;
  desks?: HazeDesk[];
  onMoveToDesk?: (hazeId: string, deskId: string) => void;
  onToggleSelect: (id: string) => void;
  onTouchHover?: () => void;
  onOpen: (id: string) => void;
  onGround: (id: string) => void;
  onDelete: (id: string) => void;
  onUnlinkAutoTag?: (hazeId: string, tagId: string) => void;
  onToggleFullscreen: (id: string) => void;
};

export function getHazeContentWeight(haze: Haze): number {
  const { title, body } = splitTitleAndBody(haze.contentMdx);
  const hasRichPreview = Boolean(
    haze.linkPreview &&
      (haze.linkPreview.title || haze.linkPreview.description || haze.linkPreview.imageUrl)
  );
  return (
    title.length +
    body.length +
    (hasRichPreview ? 120 : 0) +
    (haze.previewImageUrl ? 120 : 0)
  );
}

const DESK_TILTS = [
  "sm:-rotate-[2.1deg]",
  "sm:rotate-[1.7deg]",
  "sm:-rotate-[1.2deg]",
  "sm:rotate-[2.2deg]",
  "sm:-rotate-[0.6deg]",
  "sm:rotate-[0.9deg]",
];

export default function HazeCard({
  haze,
  selected,
  hasSelection = false,
  touchHovered = false,
  dimmed = false,
  fullscreen,
  deskPosition,
  maxDeskZ,
  shuffleNonce = 0,
  onHeightChange,
  onHoverChange,
  onPressChange,
  onDragHover,
  onDragEnd,
  onDeskDragStateChange,
  onDropToDesk,
  desks,
  onMoveToDesk,
  onToggleSelect,
  onTouchHover,
  onOpen,
  onGround,
  onDelete,
  onUnlinkAutoTag,
  onToggleFullscreen,
}: Props) {
  const { locale, t } = useI18n();
  const { title, body, titleIsUrl } = splitTitleAndBody(haze.contentMdx);
  const lastPointerTouchRef = useRef(false);
  const justDraggedRef = useRef(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [moveDeskOpen, setMoveDeskOpen] = useState(false);
  const [ogImgBroken, setOgImgBroken] = useState(false);
  const [dragPos, setDragPos] = useState<{ left: number; top: number } | null>(null);
  const [suppressTransition, setSuppressTransition] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !onHeightChange) return;
    const report = () => onHeightChange(haze.id, el.offsetHeight);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [haze.id, onHeightChange]);
  const showCheckbox = selected || hasSelection || touchHovered;
  const showActions = touchHovered || fullscreen;
  const shortNoteLines = body.split("\n").filter((l) => l.trim().length > 0).length;
  const externalUrl = haze.linkPreview?.url ?? extractFirstExternalUrl(haze.contentMdx);
  const hasRichPreview = Boolean(
    haze.linkPreview &&
      (haze.linkPreview.title ||
        haze.linkPreview.description ||
        (haze.linkPreview.imageUrl && !ogImgBroken))
  );
  const isShortNote =
    !haze.previewImageUrl &&
    !hasRichPreview &&
    title.length <= 72 &&
    body.length <= 80 &&
    shortNoteLines <= 2;
  const isTruncatedBody = !isShortNote && (body.length > 220 || shortNoteLines > 5);
  const [tagLuminanceCap] = useTagLuminanceCap();
  const [autoTagGlow] = useAutoTagGlow();
  const colorBarBg = buildHazeLBarBackground(haze.tags, tagLuminanceCap);
  const footerColorBarBg = buildHazeFooterBarBackground(haze.tags, tagLuminanceCap);
  const colorBarTailHex = getHazeColorBarTailHex(haze.tags, tagLuminanceCap);
  const seed = (hashHazeId(haze.id) ^ (Math.imul(shuffleNonce, 0x9e3779b9) >>> 0)) >>> 0;
  const deskTilt = DESK_TILTS[seed % DESK_TILTS.length];
  const isDragging = dragPos !== null;
  const isElevated = isHovered || touchHovered || fullscreen || isDragging;
  const topDeskZ = deskPosition ? Math.max(maxDeskZ ?? 1, deskPosition.zIndex) : 0;

  return (
    <div
      style={
        deskPosition
          ? {
              position: "absolute",
              left: `${deskPosition.left}px`,
              top: `${deskPosition.top}px`,
              width: `${deskPosition.width}px`,
              zIndex: isDragging ? topDeskZ + 2 : isElevated ? topDeskZ + 1 : deskPosition.zIndex,
              transform: dragPos
                ? `translate3d(${dragPos.left - deskPosition.left}px, ${dragPos.top - deskPosition.top}px, 0)`
                : undefined,
            }
          : undefined
      }
      className={`${
        deskPosition
          ? isDragging || suppressTransition
            ? "select-none"
            : "transition-[left,top,width] duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] motion-reduce:transition-none"
          : "relative"
      } ${
        deskPosition ? "" : isDragging ? "z-[30]" : isElevated ? "z-[5]" : "z-0 [@media(hover:hover)]:hover:z-[5] focus-within:z-[5]"
      }`}
    >
      <div
        ref={cardRef}
        data-haze-id={haze.id}
        role="button"
        tabIndex={0}
        className={`group relative flex w-full touch-manipulation flex-col rounded-lg border bg-surface px-4 pb-4 pt-5 shadow-[0_4px_16px_rgba(0,0,0,0.12)] transition-all duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] motion-reduce:transition-none dark:shadow-[0_10px_28px_rgba(0,0,0,0.68)] [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:rotate-0 [@media(hover:hover)]:hover:scale-[1.015] [@media(hover:hover)]:hover:rounded-b-none [@media(hover:hover)]:hover:shadow-[0_18px_48px_rgba(0,0,0,0.34)] dark:[@media(hover:hover)]:hover:shadow-[0_24px_64px_rgba(0,0,0,0.95)] ${
          isDragging ? "cursor-grabbing rotate-0 scale-[1.02]" : "cursor-pointer"
        } ${
          isElevated || selected ? "rotate-0" : `${deskTilt} motion-reduce:rotate-0`
        } ${FOCUS_RING} ${
          selected
            ? "border-accent ring-2 ring-accent/30"
            : touchHovered
              ? "-translate-y-1 scale-[1.015] rounded-b-none border-accent/50 shadow-[0_18px_48px_rgba(0,0,0,0.34)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.95)]"
              : "border-subtle [@media(hover:hover)]:hover:border-default"
        } ${fullscreen ? "border-accent ring-2 ring-accent" : ""}`}
      onMouseEnter={() => {
        setIsHovered(true);
        if (!isDragging) onHoverChange?.(true);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        onHoverChange?.(false);
      }}
      onPointerDown={(e) => {
        lastPointerTouchRef.current = e.pointerType === "touch";
        justDraggedRef.current = false;
        if (
          e.pointerType === "touch" ||
          e.button !== 0 ||
          !deskPosition ||
          fullscreen ||
          !onDragEnd
        ) {
          return;
        }
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest("button, a, input, label")) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = deskPosition.left;
        const origTop = deskPosition.top;
        let dragging = false;
        let dwellTimer: number | null = null;
        let latestLeft = origLeft;
        let latestTop = origTop;
        onPressChange?.(true);

        const onMove = (ev: PointerEvent) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (!dragging && Math.hypot(dx, dy) > 6) {
            dragging = true;
            justDraggedRef.current = true;
            window.getSelection()?.removeAllRanges();
            onDeskDragStateChange?.(haze.id);
          }
          if (dragging) {
            latestLeft = origLeft + dx;
            latestTop = Math.max(4, origTop + dy);
            setDragPos({ left: latestLeft, top: latestTop });
            if (onDragHover) {
              if (dwellTimer !== null) window.clearTimeout(dwellTimer);
              dwellTimer = window.setTimeout(() => {
                dwellTimer = null;
                onDragHover(haze.id, latestLeft, latestTop);
              }, 180);
            }
          }
        };

        const cleanup = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
          if (dwellTimer !== null) {
            window.clearTimeout(dwellTimer);
            dwellTimer = null;
          }
          onPressChange?.(false);
        };

        const onUp = (ev: PointerEvent) => {
          cleanup();
          onDeskDragStateChange?.(null);
          if (dragging) {
            setSuppressTransition(true);
            setDragPos(null);
            cardRef.current?.blur();
            const restoreTransition = () =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => setSuppressTransition(false))
              );
            if (onDropToDesk) {
              const els = document.elementsFromPoint(ev.clientX, ev.clientY);
              const deskEl = els.find(
                (el): el is HTMLElement =>
                  el instanceof HTMLElement && Boolean(el.dataset.deskId)
              );
              const targetDeskId = deskEl?.dataset.deskId;
              if (targetDeskId && targetDeskId !== haze.deskId) {
                onDropToDesk(haze.id, targetDeskId);
                restoreTransition();
                return;
              }
            }
            const finalLeft = origLeft + (ev.clientX - startX);
            const finalTop = Math.max(4, origTop + (ev.clientY - startY));
            onDragEnd(haze.id, finalLeft, finalTop);
            restoreTransition();
          }
        };

        const onCancel = () => {
          cleanup();
          onDeskDragStateChange?.(null);
          if (dragging) {
            setDragPos(null);
            cardRef.current?.blur();
            onDragEnd(haze.id, latestLeft, latestTop);
          }
        };

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
      }}
      onClick={() => {
        if (justDraggedRef.current) {
          justDraggedRef.current = false;
          return;
        }
        if (
          lastPointerTouchRef.current &&
          !touchHovered &&
          !hasSelection
        ) {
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
            aria-label={copied ? t("haze.copied") : t("haze.copy")}
            title={copied ? t("haze.copied") : t("haze.copy")}
            className={`transition-opacity ${
              touchHovered
                ? "opacity-100"
                : "opacity-0 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            }`}
            onClick={(e) => {
              e.stopPropagation();
              void navigator.clipboard?.writeText(unescapeMarkdown(haze.contentMdx));
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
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
          {onMoveToDesk && desks && desks.length > 0 && (
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                data-testid="card-move-desk-btn"
                aria-label={t("haze.desks.moveTo")}
                title={t("haze.desks.moveTo")}
                onClick={(e) => {
                  e.stopPropagation();
                  setMoveDeskOpen((o) => !o);
                }}
              >
                <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              {moveDeskOpen && (
                <Popover
                  className="right-0 top-7 z-40 min-w-[150px] p-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {desks.map((d, idx) => (
                    <button
                      key={d.id}
                      type="button"
                      data-testid="card-move-desk-option"
                      data-desk-id={d.id}
                      disabled={d.id === haze.deskId}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMoveDeskOpen(false);
                        onMoveToDesk(haze.id, d.id);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover disabled:opacity-40"
                    >
                      <span className="truncate">{d.name ?? String(idx + 1)}</span>
                      <span className="text-[10px] tabular-nums text-ink-muted">{d.hazeCount}</span>
                    </button>
                  ))}
                </Popover>
              )}
            </div>
          )}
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
          className="-mx-4 -mt-5 mb-3 h-36 w-[calc(100%+2rem)] max-w-none rounded-t-[7px] object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        {title ? (
          titleIsUrl ? null : (
            <p
              className={`text-ink-primary ${
                isShortNote
                  ? "text-[15px] font-medium leading-snug"
                  : "line-clamp-2 text-sm font-semibold leading-snug"
              }`}
            >
              {title}
            </p>
          )
        ) : (
          <p className="text-sm italic text-ink-muted">{t("cmd.untitled")}</p>
        )}
        {body && (
          <p
            className={`mt-1.5 whitespace-pre-wrap break-words leading-relaxed text-ink-secondary ${
              isShortNote ? "text-[13px]" : "line-clamp-6 text-xs"
            } ${
              isTruncatedBody
                ? "[mask-image:linear-gradient(to_bottom,black_75%,transparent_100%)]"
                : ""
            }`}
          >
            {body}
          </p>
        )}
        {externalUrl && (
          <div
            data-testid="haze-link-preview"
            className="mt-2.5 flex items-start gap-2.5 rounded-lg border border-subtle bg-surface-subtle/60 p-2 text-left transition-colors hover:border-default"
            onClick={(e) => e.stopPropagation()}
          >
            {haze.linkPreview?.imageUrl && !ogImgBroken && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={haze.linkPreview.imageUrl}
                alt=""
                onError={() => setOgImgBroken(true)}
                className="h-11 w-11 shrink-0 rounded-md object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-[11px] font-medium text-ink-muted">
                  {haze.linkPreview?.domain || formatCleanUrl(externalUrl).domain}
                </span>
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("haze.openLink")}
                  title={t("haze.openLink")}
                  className={`inline-flex shrink-0 items-center justify-center rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              {haze.linkPreview?.title ? (
                <p className="mt-0.5 line-clamp-1 text-xs font-medium text-ink-primary">
                  {haze.linkPreview.title}
                </p>
              ) : (
                <p className="mt-0.5 truncate text-xs text-ink-secondary">
                  {formatCleanUrl(externalUrl).displayText}
                </p>
              )}
              {haze.linkPreview?.description && (
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-muted">
                  {haze.linkPreview.description}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      <div
        data-testid="haze-card-footer"
        className={`absolute inset-x-[-1px] top-[calc(100%-1px)] z-20 flex origin-top items-center justify-between gap-2 rounded-b-lg border border-t-0 bg-surface px-4 pb-3 pt-1.5 shadow-[0_20px_32px_-10px_rgba(0,0,0,0.34)] transition-all duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] motion-reduce:transition-none dark:shadow-[0_24px_38px_-10px_rgba(0,0,0,0.95)] ${
          selected
            ? "border-accent"
            : touchHovered
              ? "border-accent/50"
              : "border-subtle [@media(hover:hover)]:group-hover:border-default"
        } ${
          touchHovered
            ? "pointer-events-auto translate-y-0 scale-y-100 opacity-100"
            : "pointer-events-none -translate-y-1.5 scale-y-95 opacity-0 [@media(hover:hover)]:group-hover:pointer-events-auto [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:scale-y-100 [@media(hover:hover)]:group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:scale-y-100 group-focus-within:opacity-100"
        }`}
      >
        {footerColorBarBg && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-b-[7px] border-b-4 border-l-4 border-transparent"
            style={{
              background: footerColorBarBg,
              backgroundOrigin: "border-box",
              WebkitMask:
                "linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0) border-box",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />
        )}
        <div
          data-testid="haze-card-tags"
          className="flex flex-wrap items-center gap-1"
        >
          {haze.tags.map((tItem) => {
            const colorDef = getTagColorDef(tItem.color, tagLuminanceCap);
            const isAuto = tItem.source === "auto";
            return (
              <Badge
                key={tItem.id}
                variant={colorDef ? "custom" : "accent"}
                data-tag-color={tItem.color ?? ""}
                data-tag-source={isAuto ? "auto" : "manual"}
                title={isAuto ? t("tag.autoBadge") : undefined}
                style={colorDef?.pillStyle}
                className={`group/tag ${colorDef ? `border ${colorDef.pillClass}` : ""} ${
                  isAuto ? `auto-tag-pill ${autoTagGlow ? "auto-tag-shimmer" : ""}` : ""
                }`}
              >
                {isAuto && (
                  <Sparkles className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" />
                )}
                <span>{tItem.name}</span>
                {isAuto && onUnlinkAutoTag && (
                  <button
                    type="button"
                    data-testid={`unlink-auto-tag-${tItem.id}`}
                    aria-label={t("tag.remove").replace("{name}", tItem.name)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnlinkAutoTag(haze.id, tItem.id);
                    }}
                    className={`ml-0.5 rounded text-ink-muted hover:text-danger ${FOCUS_RING}`}
                  >
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  </button>
                )}
              </Badge>
            );
          })}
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
            className="text-[11px] tabular-nums text-ink-muted"
            dateTime={haze.createdAt}
            title={new Date(haze.createdAt).toLocaleString(
              locale === "en" ? "en-US" : "es-ES"
            )}
          >
            {formatRelativeDate(haze.createdAt, locale)}
          </time>
        </div>
      </div>
      {colorBarBg && (
        <>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[7px] transition-opacity duration-[var(--motion-duration-normal)] [@media(hover:hover)]:group-hover:opacity-0 ${
              touchHovered ? "opacity-0" : "opacity-100"
            }`}
            style={{
              background: `linear-gradient(to top right, ${colorBarTailHex}1a 0%, transparent 45%)`,
            }}
          />
          <div
            data-testid="haze-color-bar"
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[7px] border-b-4 border-l-4 border-transparent [@media(hover:hover)]:group-hover:rounded-b-none [@media(hover:hover)]:group-hover:border-b-0 ${
              touchHovered ? "rounded-b-none border-b-0" : ""
            }`}
            style={{
              background: colorBarBg,
              backgroundOrigin: "border-box",
              WebkitMask:
                "linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0) border-box",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
            }}
          />
        </>
      )}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 rounded-[7px] bg-surface/60 transition-opacity duration-[var(--motion-duration-normal)] motion-reduce:transition-none ${
          dimmed && !isDragging ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
    </div>
  );
}
