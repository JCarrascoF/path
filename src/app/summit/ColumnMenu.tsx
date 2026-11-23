"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { FOCUS_RING } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";

type ColumnMenuProps = {
  name: string;
  isDone: boolean;
  canDelete: boolean;
  onRename: (name: string) => void;
  onToggleDone: () => void;
  onDelete: () => void;
};

/**
 * Menú `⋯` de la cabecera de columna (board.md R3): renombrar, borrar y
 * marcar/desmarcar como final. El disparador se revela al hover, con foco de
 * teclado y en táctil (`max-md`).
 */
export default function ColumnMenu({
  name,
  isDone,
  canDelete,
  onRename,
  onToggleDone,
  onDelete,
}: ColumnMenuProps) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const startRename = () => {
    setOpen(false);
    setDraft(name);
    setRenaming(true);
  };

  const commitRename = () => {
    const trimmed = draft.trim();
    setRenaming(false);
    if (trimmed && trimmed !== name) onRename(trimmed);
  };

  if (renaming) {
    return (
      <input
        ref={inputRef}
        value={draft}
        maxLength={50}
        aria-label={t("summit.columnName")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitRename}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitRename();
          if (e.key === "Escape") setRenaming(false);
        }}
        className={`w-full rounded border-b border-default bg-transparent text-sm font-medium text-ink-primary ${FOCUS_RING}`}
      />
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={t("summit.columnActions").replace("{name}", name)}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`rounded-md p-1 text-ink-muted opacity-0 hover:bg-surface-hover hover:text-ink-primary group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100 ${FOCUS_RING}`}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <Popover
          role="menu"
          className="absolute right-0 top-7 z-20 w-48 py-1"
        >
          <button
            type="button"
            role="menuitem"
            onClick={startRename}
            className={`block w-full px-3 py-1.5 text-left text-sm text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
          >
            {t("summit.columnRename")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onToggleDone();
            }}
            className={`block w-full px-3 py-1.5 text-left text-sm text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
          >
            {isDone ? t("summit.columnUnmarkDone") : t("summit.columnMarkDone")}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canDelete}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className={`block w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent ${FOCUS_RING}`}
          >
            {t("summit.columnDelete")}
          </button>
        </Popover>
      )}
    </div>
  );
}
