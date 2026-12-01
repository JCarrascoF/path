"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { FOCUS_RING } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";

/**
 * Menú contextual de una card en el tablero Summit (`⋯`).
 * Se posiciona en `fixed` respecto al trigger para no quedar recortado por
 * el scroll (`overflow-y-auto`) de la columna; el `createPortal` lo saca del
 * flujo de la card para que no lo recorte.
 */
export default function CardMenu({
  title,
  selected,
  disabled,
  columns = [],
  currentColumnId,
  onToggleSelect,
  onMoveToColumn,
  onArchive,
  onDelete,
}: {
  title: string;
  selected: boolean;
  disabled?: boolean;
  columns?: { id: string; name: string }[];
  currentColumnId?: string;
  onToggleSelect: () => void;
  onMoveToColumn?: (columnId: string) => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const otherColumns = onMoveToColumn
    ? columns.filter((col) => col.id !== currentColumnId)
    : [];

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        !(menuRef.current && menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const toggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      // Aproximado: 3 menu items (px-3 py-1.5, text-xs) + contenedor py-1.
      const menuHeight =
        104 + (otherColumns.length > 0 ? 32 + otherColumns.length * 28 : 0);
      const openUp = rect.bottom + menuHeight > window.innerHeight - 12;
      setPos({
        top: openUp ? rect.top - menuHeight : rect.bottom + 4,
        right: window.innerWidth - rect.right,
      });
    }
    setOpen((v) => !v);
  };

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={t("summit.cardActions").replace("{title}", title || t("summit.cardUntitled"))}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className={`rounded p-0.5 text-ink-muted opacity-0 hover:bg-surface-hover hover:text-ink-primary group-hover/card:opacity-100 focus-visible:opacity-100 max-md:opacity-100 ${FOCUS_RING}`}
      >
        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <Popover
            ref={menuRef}
            role="menu"
            style={{ top: pos.top, right: pos.right }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="fixed z-50 w-40 py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onToggleSelect();
              }}
              className={`block w-full px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover ${FOCUS_RING}`}
            >
              {selected ? t("summit.cardDeselect") : t("summit.cardSelect")}
            </button>
            {otherColumns.length > 0 && (
              <>
                <div className="my-1 border-t border-subtle" role="separator" />
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                  {t("summit.moveToColumn")}
                </div>
                {otherColumns.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    role="menuitem"
                    disabled={disabled}
                    onClick={() => {
                      setOpen(false);
                      onMoveToColumn?.(col.id);
                    }}
                    className={`block w-full truncate px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    {col.name}
                  </button>
                ))}
              </>
            )}
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onArchive();
              }}
              className={`block w-full px-3 py-1.5 text-left text-xs text-ink-primary hover:bg-surface-hover disabled:opacity-40 ${FOCUS_RING}`}
            >
              {t("summit.archive")}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
              className={`block w-full px-3 py-1.5 text-left text-xs text-danger hover:bg-surface-hover disabled:opacity-40 ${FOCUS_RING}`}
            >
              {t("summit.deleteCard")}
            </button>
          </Popover>,
          document.body
        )}
    </div>
  );
}
