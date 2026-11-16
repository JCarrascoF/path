"use client";

import { useEffect, useRef, useState } from "react";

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
        aria-label="Nombre de la columna"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitRename}
        onKeyDown={(e) => {
          if (e.key === "Enter") commitRename();
          if (e.key === "Escape") setRenaming(false);
        }}
        className="w-full text-sm font-medium bg-transparent border-b border-gray-400 dark:border-gray-500 outline-none"
      />
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={`Acciones de la columna ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 rounded px-1 leading-none"
      >
        ⋯
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-6 z-20 w-48 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={startRename}
            className="block w-full text-left text-sm px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            Renombrar
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onToggleDone();
            }}
            className="block w-full text-left text-sm px-3 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {isDone ? "Desmarcar como final" : "Marcar como final"}
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canDelete}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="block w-full text-left text-sm px-3 py-1.5 text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            Borrar columna
          </button>
        </div>
      )}
    </div>
  );
}
