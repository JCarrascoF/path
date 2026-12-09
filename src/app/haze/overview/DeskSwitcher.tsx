"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Layers, MoreHorizontal, Plus, RotateCcw, Tags } from "lucide-react";
import type { HazeDesk } from "@/lib/api";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Popover } from "@/components/ui/Popover";
import { useI18n } from "@/lib/i18n";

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
  virtualPageCount: number;
  virtualPageIndex: number;
  onSelectVirtualPage: (index: number) => void;
  onRestoreCustomDesks: () => void;
  draggingHazeId: string | null;
};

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
  virtualPageCount,
  virtualPageIndex,
  onSelectVirtualPage,
  onRestoreCustomDesks,
  draggingHazeId,
}: Props) {
  const { t } = useI18n();
  const [selectedDeskIds, setSelectedDeskIds] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renamingDeskId, setRenamingDeskId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [merging, setMerging] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  // Prune selected desk IDs that no longer exist
  useEffect(() => {
    const valid = new Set(desks.map((d) => d.id));
    setSelectedDeskIds((prev) => prev.filter((id) => valid.has(id)));
  }, [desks]);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [menuOpen]);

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
        className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle/60 bg-surface-subtle/50 px-3 py-1.5 md:px-4"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-ink-muted">
            {t("haze.desks.filteredMode")}
          </span>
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
                    : "border border-subtle bg-surface text-ink-secondary hover:border-default hover:text-ink-primary"
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
        <Button
          variant="secondary"
          size="xs"
          data-testid="restore-desks-btn"
          onClick={onRestoreCustomDesks}
          className="gap-1"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>{t("haze.desks.restoreCustom")}</span>
        </Button>
      </div>
    );
  }

  return (
    <div
      data-testid="desk-switcher"
      data-mode="custom"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle/60 bg-surface-subtle/40 px-3 py-1.5 md:px-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {desks.map((desk, idx) => {
          const isActive = desk.id === activeDesk?.id;
          const isSelectedForMerge = selectedDeskIds.includes(desk.id);
          const isDropCandidate = draggingHazeId !== null && !isActive;
          const label = desk.name ?? String(idx + 1);

          if (renamingDeskId === desk.id) {
            return (
              <form
                key={desk.id}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitRename();
                }}
                className="inline-flex items-center gap-1"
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
                  className="h-6 w-36 rounded-full px-2.5 text-xs"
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
              className={`group/desk relative inline-flex h-6 items-center gap-1 rounded-full border pl-1.5 pr-2 text-xs font-medium transition-colors ${
                isDropCandidate
                  ? "border-accent border-dashed bg-accent-soft/60 text-ink-primary"
                  : isActive
                    ? "border-accent bg-accent text-accent-fg shadow-sm"
                    : "border-subtle bg-surface text-ink-secondary hover:border-default hover:text-ink-primary"
              }`}
            >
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
                  className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded border text-[10px] transition-opacity ${
                    isSelectedForMerge
                      ? isActive
                        ? "border-accent-fg bg-accent-fg text-accent opacity-100"
                        : "border-accent bg-accent text-accent-fg opacity-100"
                      : selectedDeskIds.length > 0
                        ? "border-current/40 opacity-80"
                        : "border-current/40 opacity-0 group-hover/desk:opacity-75 focus-visible:opacity-100"
                  }`}
                >
                  {isSelectedForMerge && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectDesk(desk.id)}
                className={`inline-flex items-center gap-1 ${FOCUS_RING} rounded-full`}
              >
                <span className="max-w-[140px] truncate">{label}</span>
                <span
                  className={`text-[10px] tabular-nums ${
                    isActive ? "opacity-80" : "text-ink-muted"
                  }`}
                >
                  {desk.hazeCount}
                </span>
              </button>
            </div>
          );
        })}

        <button
          type="button"
          data-testid="create-desk-btn"
          aria-label={t("haze.desks.create")}
          title={t("haze.desks.create")}
          onClick={onCreateDesk}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-default bg-surface text-ink-secondary transition-colors hover:border-accent hover:text-ink-primary ${FOCUS_RING}`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {selectedDeskIds.length >= 2 && (
          <Button
            variant="primary"
            size="xs"
            data-testid="merge-desks-btn"
            disabled={merging}
            onClick={() => void handleMergeSelected()}
            className="gap-1"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            <span>
              {t("haze.desks.merge")} ({selectedDeskIds.length})
            </span>
          </Button>
        )}

        {activeDesk && (
          <div ref={menuWrapRef} className="relative">
            <button
              type="button"
              data-testid="desk-actions-btn"
              aria-label={t("haze.desks.actions")}
              title={t("haze.desks.actions")}
              onClick={() => setMenuOpen((o) => !o)}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-full border border-subtle bg-surface text-ink-secondary hover:border-default hover:text-ink-primary ${FOCUS_RING}`}
            >
              <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {menuOpen && (
              <Popover className="right-0 top-7 z-30 min-w-[190px] p-1">
                <button
                  type="button"
                  data-testid="rename-desk-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    setRenameValue(activeDesk.name ?? "");
                    setRenamingDeskId(activeDesk.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
                >
                  <span>{t("haze.desks.rename")}</span>
                </button>
                <button
                  type="button"
                  data-testid="ground-desk-btn"
                  disabled={activeDesk.hazeCount === 0}
                  onClick={() => {
                    setMenuOpen(false);
                    onGroundDesk(activeDesk.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover disabled:opacity-40"
                >
                  <span>{t("haze.desks.ground")}</span>
                </button>
                <button
                  type="button"
                  data-testid="group-desks-by-tags-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    onGroupByTags();
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover"
                >
                  <Tags className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span>{t("haze.desks.groupByTags")}</span>
                </button>
              </Popover>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
