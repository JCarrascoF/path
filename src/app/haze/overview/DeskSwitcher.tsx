"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Tags,
} from "lucide-react";
import type { HazeDesk, HazeDeskPreviewItem } from "@/lib/api";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";
import { useI18n } from "@/lib/i18n";
import { getTagColorDef } from "@/lib/tagColors";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";
import { computeDeskLayout, type DeskCardPosition } from "./deskLayout";

type Props = {
  desks: HazeDesk[];
  activeDeskId: string | null;
  onSelectDesk: (deskId: string) => void;
  onCreateDesk: () => void;
  onRenameDesk: (deskId: string, name: string | null) => Promise<void>;
  onMergeDesks: (sourceDeskIds: string[], targetDeskId: string) => Promise<void>;
  onGroundDesk: (deskId: string) => void;
  onGroupByTags: () => void;
  isTemporalMode: boolean;
  hasActiveFilters?: boolean;
  matchingHazeIds?: Set<string>;
  onJumpToDeskFromFiltered?: (deskId: string) => void;
  virtualPageCount: number;
  virtualPageIndex: number;
  onSelectVirtualPage: (index: number) => void;
  onRestoreCustomDesks: () => void;
  draggingHazeId: string | null;
  shuffleNonce?: number;
  containerWidth?: number;
  availableHeight?: number;
  activeDeskPositions?: Record<string, DeskCardPosition>;
  cardHeights?: Record<string, number>;
};

const COLLAPSED_KEY = "haze.desks.collapsed";

function readCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

type MiniRect = {
  id: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  hex: string | null;
};

function DeskMinimap({
  hazes,
  shuffleNonce = 0,
  tagLuminanceCap,
  matchingHazeIds,
  dimUnmatched,
  containerWidth = 1200,
  availableHeight = 620,
  overridePositions,
  cardHeights,
}: {
  hazes: HazeDeskPreviewItem[];
  shuffleNonce?: number;
  tagLuminanceCap: number;
  matchingHazeIds?: Set<string>;
  dimUnmatched?: boolean;
  containerWidth?: number;
  availableHeight?: number;
  overridePositions?: Record<string, DeskCardPosition>;
  cardHeights?: Record<string, number>;
}) {
  const rects = useMemo<MiniRect[]>(() => {
    if (hazes.length === 0) return [];
    const effW = Math.max(640, containerWidth);
    const effH = Math.max(300, availableHeight);
    const positions =
      overridePositions ??
      computeDeskLayout(
        hazes.map((h) => ({
          id: h.id,
          contentWeight: h.contentWeight,
          measuredHeight: cardHeights?.[h.id],
          tagIds: h.tagIds,
          posX: h.posX,
          posY: h.posY,
          posZ: h.posZ,
        })),
        effW,
        shuffleNonce,
        effH
      ).positions;

    return hazes.map((h) => {
      const pos = positions[h.id];
      const colorDef = getTagColorDef(h.color, tagLuminanceCap);
      const hex = colorDef?.hex ?? null;
      if (!pos) {
        return {
          id: h.id,
          leftPct: 10,
          topPct: 15,
          widthPct: 18,
          heightPct: 14,
          hex,
        };
      }
      const estH = cardHeights?.[h.id] ?? 92 + Math.min(160, Math.round(h.contentWeight * 0.32));
      const leftPct = Math.max(2, Math.min(84, (pos.left / effW) * 100));
      const topPct = Math.max(4, Math.min(80, (pos.top / effH) * 100));
      const widthPct = Math.max(10, Math.min(34, (pos.width / effW) * 100));
      const heightPct = Math.max(10, Math.min(28, (estH / effH) * 100));
      return { id: h.id, leftPct, topPct, widthPct, heightPct, hex };
    });
  }, [
    hazes,
    shuffleNonce,
    tagLuminanceCap,
    containerWidth,
    availableHeight,
    overridePositions,
    cardHeights,
  ]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative h-full w-full overflow-hidden rounded-[6px] bg-canvas/60"
    >
      {rects.map((r) => {
        const isMatch = !dimUnmatched || (matchingHazeIds?.has(r.id) ?? false);
        return (
          <span
            key={r.id}
            style={{
              left: `${r.leftPct}%`,
              top: `${r.topPct}%`,
              width: `${r.widthPct}%`,
              height: `${r.heightPct}%`,
              ...(r.hex ? { backgroundColor: r.hex } : {}),
            }}
            className={`absolute rounded-[2px] transition-opacity ${
              r.hex ? "" : "bg-ink-muted/50"
            } ${
              dimUnmatched
                ? isMatch
                  ? "opacity-100 ring-1 ring-accent"
                  : "opacity-15"
                : "opacity-80"
            }`}
          />
        );
      })}
    </div>
  );
}

export default function DeskSwitcher({
  desks,
  activeDeskId,
  onSelectDesk,
  onCreateDesk,
  onRenameDesk,
  onMergeDesks,
  onGroundDesk,
  onGroupByTags,
  isTemporalMode,
  hasActiveFilters = false,
  matchingHazeIds,
  onJumpToDeskFromFiltered,
  virtualPageCount,
  virtualPageIndex,
  onSelectVirtualPage,
  onRestoreCustomDesks,
  draggingHazeId,
  shuffleNonce = 0,
  containerWidth = 1200,
  availableHeight = 620,
  activeDeskPositions,
  cardHeights,
}: Props) {
  const { t } = useI18n();
  const [tagLuminanceCap] = useTagLuminanceCap();
  const [selectedDeskIds, setSelectedDeskIds] = useState<string[]>([]);
  const [menuState, setMenuState] = useState<{ deskId: string; top: number; left: number } | null>(
    null
  );
  const [renamingDeskId, setRenamingDeskId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [merging, setMerging] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      /* noop */
    }
  }, [collapsed]);

  // Auto-expand when dragging a HazeCard (desks.md R4)
  useEffect(() => {
    if (draggingHazeId !== null && collapsed) {
      setCollapsed(false);
    }
  }, [draggingHazeId, collapsed]);

  // Prune selected desk IDs that no longer exist
  useEffect(() => {
    const valid = new Set(desks.map((d) => d.id));
    setSelectedDeskIds((prev) => prev.filter((id) => valid.has(id)));
  }, [desks]);

  useEffect(() => {
    if (!menuState) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (menuWrapRef.current && menuWrapRef.current.contains(target)) return;
      if (target?.closest("[data-desk-actions-trigger]")) return;
      setMenuState(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuState(null);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuState]);

  useEffect(() => {
    if (renamingDeskId) {
      setTimeout(() => renameInputRef.current?.focus(), 0);
    }
  }, [renamingDeskId]);

  const activeDesk = desks.find((d) => d.id === activeDeskId) ?? desks[0] ?? null;

  const toggleDeskSelection = (id: string) => {
    setSelectedDeskIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleMergeSelected = async () => {
    if (selectedDeskIds.length < 2) return;
    const targetDeskId =
      activeDeskId && selectedDeskIds.includes(activeDeskId)
        ? activeDeskId
        : selectedDeskIds[0];
    const sourceDeskIds = selectedDeskIds.filter((id) => id !== targetDeskId);
    setMerging(true);
    try {
      await onMergeDesks(sourceDeskIds, targetDeskId);
      setSelectedDeskIds([]);
    } finally {
      setMerging(false);
    }
  };

  const submitRename = async () => {
    if (!renamingDeskId) return;
    const id = renamingDeskId;
    const val = renameValue.trim();
    setRenamingDeskId(null);
    await onRenameDesk(id, val.length > 0 ? val : null);
  };

  if (isTemporalMode) {
    return (
      <div
        data-testid="desk-switcher"
        data-mode="temporal"
        className="flex max-w-full flex-wrap items-center justify-center gap-2"
      >
        <div className="flex items-center gap-1">
          {Array.from({ length: Math.max(1, virtualPageCount) }, (_, idx) => {
            const active = idx === virtualPageIndex;
            return (
              <button
                key={idx}
                type="button"
                data-testid="virtual-desk-tab"
                data-virtual-index={idx}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelectVirtualPage(idx)}
                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-xs font-medium transition-colors ${FOCUS_RING} ${
                  active
                    ? "bg-accent text-accent-fg shadow-sm"
                    : "bg-surface/80 text-ink-secondary hover:bg-surface hover:text-ink-primary"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {desks.length > 0 && (
          <div
            role="list"
            aria-label={t("haze.desks.label")}
            className="flex max-w-full items-start justify-center gap-2 overflow-x-auto px-1.5 py-1"
          >
            {desks.map((desk, idx) => {
              const label = desk.name ?? String(idx + 1);
              const deskHazes = desk.hazes ?? [];
              const matchCount =
                hasActiveFilters && matchingHazeIds
                  ? deskHazes.filter((h) => matchingHazeIds.has(h.id)).length
                  : 0;
              return (
                <button
                  key={desk.id}
                  type="button"
                  role="listitem"
                  data-testid="filtered-desk-thumbnail"
                  data-desk-id={desk.id}
                  aria-label={
                    hasActiveFilters
                      ? `${t("haze.desks.deskAria")
                          .replace("{label}", label)
                          .replace("{count}", String(desk.hazeCount))} (${t("haze.desks.matchesAria").replace("{count}", String(matchCount))})`
                      : t("haze.desks.deskAria")
                          .replace("{label}", label)
                          .replace("{count}", String(desk.hazeCount))
                  }
                  onClick={() => onJumpToDeskFromFiltered?.(desk.id)}
                  className={`group flex w-[88px] shrink-0 flex-col items-center gap-0.5 rounded-lg transition-all hover:opacity-100 ${FOCUS_RING} ${
                    draggingHazeId !== null
                      ? "bg-accent/10 opacity-100 ring-1 ring-accent/60"
                      : hasActiveFilters
                        ? matchCount > 0
                          ? "opacity-90"
                          : "opacity-45"
                        : "opacity-80"
                  }`}
                >
                  <div className="relative h-[36px] w-full overflow-hidden rounded-lg bg-surface/85 p-0.5 shadow-sm transition-shadow group-hover:ring-1 group-hover:ring-accent">
                    <DeskMinimap
                      hazes={deskHazes}
                      shuffleNonce={shuffleNonce}
                      tagLuminanceCap={tagLuminanceCap}
                      matchingHazeIds={matchingHazeIds}
                      dimUnmatched={hasActiveFilters}
                      containerWidth={containerWidth}
                      availableHeight={availableHeight}
                      cardHeights={cardHeights}
                    />
                    {hasActiveFilters && matchCount > 0 && (
                      <span
                        data-testid="desk-match-badge"
                        className="absolute right-1 top-1 rounded-full bg-accent px-1 text-[9px] font-semibold leading-tight text-accent-fg shadow-sm tabular-nums"
                      >
                        {matchCount}
                      </span>
                    )}
                  </div>
                  <span className="line-clamp-2 w-full text-center text-[10px] font-medium leading-tight text-ink-secondary group-hover:text-ink-primary">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <Button
          variant="secondary"
          size="xs"
          data-testid="restore-desks-btn"
          onClick={onRestoreCustomDesks}
          className="gap-1 rounded-full bg-surface shadow-sm"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>{t("haze.desks.restoreCustom")}</span>
        </Button>
      </div>
    );
  }

  if (collapsed) {
    const activeIdx = desks.findIndex((d) => d.id === activeDesk?.id);
    const activeLabel = activeDesk ? activeDesk.name ?? String(Math.max(1, activeIdx + 1)) : "1";
    return (
      <div
        data-testid="desk-switcher"
        data-mode="custom"
        data-collapsed="true"
        className="flex items-center justify-center gap-2"
      >
        <button
          type="button"
          data-testid="toggle-desks-collapse-btn"
          aria-label={t("haze.desks.expand")}
          title={t("haze.desks.expand")}
          aria-expanded={false}
          onClick={() => setCollapsed(false)}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full bg-surface px-2.5 text-xs text-ink-secondary shadow-sm transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
        >
          <span className="font-medium text-ink-primary">{activeLabel}</span>
          {activeDesk && (
            <span className="text-[11px] tabular-nums text-ink-muted">
              {activeDesk.hazeCount}
            </span>
          )}
          <ChevronDown className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="desk-switcher"
      data-mode="custom"
      data-collapsed="false"
      className="flex max-w-full items-center justify-center gap-2"
    >
      <div
        role="tablist"
        aria-label={t("haze.desks.label")}
        className="flex min-w-0 max-w-full items-start justify-center gap-2 overflow-x-auto px-1.5 py-1"
      >
        {desks.map((desk, idx) => {
          const isActive = desk.id === activeDesk?.id;
          const isSelectedForMerge = selectedDeskIds.includes(desk.id);
          const isDropCandidate = draggingHazeId !== null && !isActive;
          const label = desk.name ?? String(idx + 1);
          const deskHazes = desk.hazes ?? [];
          const ariaLabel = `${t("haze.desks.deskAria")
            .replace("{label}", label)
            .replace("{count}", String(desk.hazeCount))}${isActive ? `, ${t("haze.desks.activeTag")}` : ""}`;

          if (renamingDeskId === desk.id) {
            return (
              <form
                key={desk.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitRename();
                }}
                className="inline-flex shrink-0 items-center gap-1"
              >
                <Input
                  ref={renameInputRef}
                  data-testid="desk-rename-input"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setRenamingDeskId(null);
                  }}
                  onBlur={() => void submitRename()}
                  placeholder={t("haze.desks.renamePlaceholder")}
                  className="h-9 w-36 rounded-lg px-2.5 text-xs"
                  maxLength={40}
                />
              </form>
            );
          }

          return (
            <div
              key={desk.id}
              data-testid="desk-tab"
              data-desk-id={desk.id}
              data-active={isActive ? "true" : "false"}
              className="group/desk relative flex w-[96px] shrink-0 flex-col items-center gap-0.5"
            >
              <div className="relative h-[38px] w-full">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={ariaLabel}
                  onClick={() => onSelectDesk(desk.id)}
                  className={`block h-full w-full overflow-hidden rounded-lg p-0.5 shadow-sm transition-all ${FOCUS_RING} ${
                    isDropCandidate
                      ? "border border-dashed border-accent bg-accent-soft/60 ring-1 ring-accent"
                      : isActive
                        ? "bg-surface ring-2 ring-accent"
                        : "bg-surface/75 opacity-80 group-hover/desk:bg-surface group-hover/desk:opacity-100"
                  }`}
                >
                  <DeskMinimap
                    hazes={deskHazes}
                    shuffleNonce={shuffleNonce}
                    tagLuminanceCap={tagLuminanceCap}
                    containerWidth={containerWidth}
                    availableHeight={availableHeight}
                    overridePositions={isActive ? activeDeskPositions : undefined}
                    cardHeights={cardHeights}
                  />
                </button>

                {desks.length > 1 && (
                  <button
                    type="button"
                    data-testid="desk-select-checkbox"
                    aria-label={t("haze.desks.selectDesk")}
                    aria-pressed={isSelectedForMerge}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleDeskSelection(desk.id);
                    }}
                    className={`absolute left-1 top-1 z-10 inline-flex h-3.5 w-3.5 items-center justify-center rounded border text-[10px] transition-opacity ${FOCUS_RING} ${
                      isSelectedForMerge
                        ? "border-accent bg-accent text-accent-fg opacity-100"
                        : selectedDeskIds.length > 0
                          ? "border-default bg-surface/90 opacity-85"
                          : "border-default bg-surface/90 opacity-0 group-hover/desk:opacity-90 focus-visible:opacity-100"
                    }`}
                  >
                    {isSelectedForMerge && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                  </button>
                )}

                <button
                  type="button"
                  data-desk-actions-trigger="true"
                  data-testid={isActive ? "desk-actions-btn" : `desk-actions-btn-${desk.id}`}
                  aria-label={`${t("haze.desks.actions")} (${label})`}
                  title={t("haze.desks.actions")}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (menuState?.deskId === desk.id) {
                      setMenuState(null);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    setMenuState({
                      deskId: desk.id,
                      top: rect.bottom + 6,
                      left: Math.min(window.innerWidth - 204, rect.left),
                    });
                  }}
                  className={`absolute bottom-1 right-1 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-surface-hover text-ink-primary shadow-md transition-opacity hover:bg-surface-active ${FOCUS_RING} ${
                    menuState?.deskId === desk.id
                      ? "opacity-100"
                      : "opacity-0 group-hover/desk:opacity-100 focus-visible:opacity-100"
                  }`}
                >
                  <MoreHorizontal className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <div className="pointer-events-none flex w-full items-start justify-center gap-1 px-0.5 text-[10px] leading-tight">
                <span
                  className={`line-clamp-2 text-center ${
                    isActive ? "font-semibold text-ink-primary" : "font-medium text-ink-secondary"
                  }`}
                >
                  {label}
                </span>
                <span className="shrink-0 tabular-nums text-[9px] text-ink-muted">
                  {desk.hazeCount}
                </span>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          data-testid="create-desk-btn"
          aria-label={t("haze.desks.create")}
          title={t("haze.desks.create")}
          onClick={onCreateDesk}
          className={`inline-flex h-[38px] w-[46px] shrink-0 items-center justify-center rounded-lg border border-dashed border-default/60 bg-surface/40 text-ink-secondary transition-colors hover:border-accent hover:bg-surface hover:text-ink-primary ${FOCUS_RING}`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {selectedDeskIds.length >= 2 && (
          <Button
            variant="primary"
            size="xs"
            data-testid="merge-desks-btn"
            disabled={merging}
            onClick={() => void handleMergeSelected()}
            className="gap-1 rounded-full"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            <span>
              {t("haze.desks.merge")} ({selectedDeskIds.length})
            </span>
          </Button>
        )}

        <button
          type="button"
          data-testid="toggle-desks-collapse-btn"
          aria-label={t("haze.desks.collapse")}
          title={t("haze.desks.collapse")}
          aria-expanded={true}
          onClick={() => setCollapsed(true)}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary hover:border-default hover:text-ink-primary ${FOCUS_RING}`}
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {menuState && (() => {
        const targetDesk = desks.find((d) => d.id === menuState.deskId);
        if (!targetDesk) return null;
        return (
          <div
            ref={menuWrapRef}
            style={{ top: menuState.top, left: menuState.left }}
            className="fixed z-40"
          >
            <Popover className="min-w-[190px] p-1">
              <button
                type="button"
                data-testid="rename-desk-btn"
                onClick={() => {
                  setMenuState(null);
                  setRenameValue(targetDesk.name ?? "");
                  setRenamingDeskId(targetDesk.id);
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
              >
                <span>{t("haze.desks.rename")}</span>
              </button>
              <button
                type="button"
                data-testid="ground-desk-btn"
                disabled={targetDesk.hazeCount === 0}
                onClick={() => {
                  setMenuState(null);
                  onGroundDesk(targetDesk.id);
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover disabled:opacity-40"
              >
                <span>{t("haze.desks.ground")}</span>
              </button>
              <button
                type="button"
                data-testid="group-desks-by-tags-btn"
                onClick={() => {
                  setMenuState(null);
                  onGroupByTags();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
              >
                <Tags className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>{t("haze.desks.groupByTags")}</span>
              </button>
            </Popover>
          </div>
        );
      })()}
    </div>
  );
}
