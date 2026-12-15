"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, Flag, FolderInput, Tag as TagIcon } from "lucide-react";
import type { SummitCard, SummitColumn, SummitPriority, Tag } from "@/lib/api";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Popover } from "@/components/ui/Popover";
import { useI18n } from "@/lib/i18n";

type ActiveMenu = "move" | "priority" | "dueDate" | "tags" | null;

type Props = {
  selectedCards: SummitCard[];
  hasArchived: boolean;
  columns: SummitColumn[];
  allTags: Tag[];
  isPending: boolean;
  onMoveToColumn: (columnId: string) => Promise<void>;
  onSetPriority: (priority: SummitPriority | null) => Promise<void>;
  onSetDueDate: (dueDate: string | null) => Promise<void>;
  onUpdateTags: (patch: { addTagIds?: string[]; removeTagIds?: string[] }) => Promise<void>;
  onArchive: () => Promise<void>;
  onUnarchive: () => Promise<void>;
  onRequestDelete: () => void;
  onClearSelection: () => void;
};

function TriStateCheckbox({
  state,
}: {
  state: "all" | "some" | "none";
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = state === "some";
    }
  }, [state]);

  return (
    <input
      ref={ref}
      type="checkbox"
      readOnly
      tabIndex={-1}
      checked={state === "all"}
      className="pointer-events-none h-3.5 w-3.5 shrink-0 rounded accent-interactive"
    />
  );
}

/**
 * Barra de acciones en bloque sobre cards seleccionadas en Summit (board.md R15–R16).
 */
export default function BatchBar({
  selectedCards,
  hasArchived,
  columns,
  allTags,
  isPending,
  onMoveToColumn,
  onSetPriority,
  onSetDueDate,
  onUpdateTags,
  onArchive,
  onUnarchive,
  onRequestDelete,
  onClearSelection,
}: Props) {
  const { t } = useI18n();
  const [openMenu, setOpenMenu] = useState<ActiveMenu>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [openMenu]);

  const toggleMenu = (menu: Exclude<ActiveMenu, null>) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={t("summit.actionsSelection")}
      className="flex flex-wrap items-center gap-2 border-t border-subtle bg-surface px-4 py-2"
    >
      <span className="text-xs font-medium text-ink-secondary">
        {t("summit.selectedCount").replace("{count}", String(selectedCards.length))}
      </span>

      {!hasArchived && (
        <>
          <div className="relative">
            <Button
              variant="secondary"
              size="xs"
              disabled={isPending}
              aria-expanded={openMenu === "move"}
              onClick={() => toggleMenu("move")}
            >
              <FolderInput className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("summit.moveTo")}</span>
            </Button>
            {openMenu === "move" && (
              <Popover
                role="menu"
                className="absolute bottom-full left-0 z-50 mb-1.5 w-48 py-1 shadow-lg"
              >
                {columns.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    role="menuitem"
                    disabled={isPending}
                    onClick={() => {
                      setOpenMenu(null);
                      void onMoveToColumn(col.id);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
                  >
                    <span className="truncate">{col.name}</span>
                  </button>
                ))}
              </Popover>
            )}
          </div>

          <div className="relative">
            <Button
              variant="secondary"
              size="xs"
              disabled={isPending}
              aria-expanded={openMenu === "priority"}
              onClick={() => toggleMenu("priority")}
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("summit.priority")}</span>
            </Button>
            {openMenu === "priority" && (
              <Popover
                role="menu"
                className="absolute bottom-full left-0 z-50 mb-1.5 w-40 py-1 shadow-lg"
              >
                {(["high", "medium", "low"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="menuitem"
                    disabled={isPending}
                    onClick={() => {
                      setOpenMenu(null);
                      void onSetPriority(p);
                    }}
                    className={`block w-full px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
                  >
                    {t(`summit.priority.${p}`)}
                  </button>
                ))}
                <div className="my-1 border-t border-subtle" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={isPending}
                  onClick={() => {
                    setOpenMenu(null);
                    void onSetPriority(null);
                  }}
                  className={`block w-full px-3 py-1.5 text-left text-xs text-ink-muted hover:bg-surface-hover ${FOCUS_RING}`}
                >
                  {t("summit.noPriority")}
                </button>
              </Popover>
            )}
          </div>

          <div className="relative">
            <Button
              variant="secondary"
              size="xs"
              disabled={isPending}
              aria-expanded={openMenu === "dueDate"}
              onClick={() => toggleMenu("dueDate")}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("summit.dueDate")}</span>
            </Button>
            {openMenu === "dueDate" && (
              <Popover className="absolute bottom-full left-0 z-50 mb-1.5 w-48 p-2 shadow-lg">
                <div className="flex flex-col gap-2">
                  <input
                    type="date"
                    aria-label={t("summit.dueDate")}
                    disabled={isPending}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      setOpenMenu(null);
                      void onSetDueDate(val);
                    }}
                    className={`w-full rounded border border-default bg-surface px-2 py-1 text-xs text-ink-primary ${FOCUS_RING}`}
                  />
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={isPending}
                    onClick={() => {
                      setOpenMenu(null);
                      void onSetDueDate(null);
                    }}
                    className="justify-start text-ink-muted"
                  >
                    {t("summit.clearDueDate")}
                  </Button>
                </div>
              </Popover>
            )}
          </div>

          <div className="relative">
            <Button
              variant="secondary"
              size="xs"
              disabled={isPending}
              aria-expanded={openMenu === "tags"}
              onClick={() => toggleMenu("tags")}
            >
              <TagIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("summit.tags")}</span>
            </Button>
            {openMenu === "tags" && (
              <Popover className="absolute bottom-full left-0 z-50 mb-1.5 max-h-60 w-52 overflow-y-auto py-1 shadow-lg">
                {allTags.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-ink-muted">
                    {t("summit.noTagsAvailable")}
                  </p>
                ) : (
                  allTags.map((tag) => {
                    const count = selectedCards.filter((c) =>
                      c.tags.some((ct) => ct.id === tag.id)
                    ).length;
                    const state: "all" | "some" | "none" =
                      count === selectedCards.length
                        ? "all"
                        : count > 0
                          ? "some"
                          : "none";
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        disabled={isPending}
                        data-tag-state={state}
                        onClick={() => {
                          if (state === "all") {
                            void onUpdateTags({ removeTagIds: [tag.id] });
                          } else {
                            void onUpdateTags({ addTagIds: [tag.id] });
                          }
                        }}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
                      >
                        <TriStateCheckbox state={state} />
                        {tag.color && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: tag.color }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{tag.name}</span>
                      </button>
                    );
                  })
                )}
              </Popover>
            )}
          </div>
        </>
      )}

      {hasArchived ? (
        <Button
          variant="secondary"
          size="xs"
          disabled={isPending}
          onClick={() => void onUnarchive()}
        >
          {t("summit.unarchive")}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="xs"
          disabled={isPending}
          onClick={() => void onArchive()}
        >
          {t("summit.archive")}
        </Button>
      )}

      <Button
        variant="secondary"
        size="xs"
        disabled={isPending}
        onClick={onRequestDelete}
        className="text-danger hover:text-danger"
      >
        {t("common.delete")}
      </Button>

      <Button
        variant="link"
        size="xs"
        onClick={onClearSelection}
      >
        {t("summit.deselectAll")}
      </Button>
    </div>
  );
}
