"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import type { SummitCard } from "@/lib/api";

/**
 * Vista de archivadas (board.md R13, R14, X7): solo permite desarchivar y
 * borrar definitivamente, con confirmación explícita.
 */
export default function ArchivedCards({
  cards,
  isPending,
  onUnarchive,
  onDelete,
}: {
  cards: SummitCard[];
  isPending: boolean;
  onUnarchive: (id: string) => void;
  onDelete: (ids: string[]) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<SummitCard | null>(null);

  if (cards.length === 0) {
    return (
      <p className="p-4 text-sm text-gray-500 dark:text-gray-400">
        No hay cards archivadas.
      </p>
    );
  }

  return (
    <div className="p-4 max-w-2xl">
      <ul className="space-y-2" aria-label="Cards archivadas">
        {cards.map((card) => (
          <li
            key={card.id}
            className="flex items-center gap-3 rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 px-3 py-2"
          >
            <span className="flex-1 text-sm text-gray-900 dark:text-gray-100 truncate">
              {card.title || (
                <span className="text-gray-400 dark:text-gray-500">Sin título</span>
              )}
            </span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => onUnarchive(card.id)}
              className="text-xs px-2 py-1 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40"
            >
              Desarchivar
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setPendingDelete(card)}
              className="text-xs px-2 py-1 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 rounded hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-40"
            >
              Borrar
            </button>
          </li>
        ))}
      </ul>

      {pendingDelete && (
        <ConfirmDialog
          title="Borrar card definitivamente"
          confirmLabel="Borrar"
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            onDelete([pendingDelete.id]);
            setPendingDelete(null);
          }}
          body={
            <>
              Se eliminará «{pendingDelete.title || "Sin título"}» de forma permanente.
              Esta acción no se puede deshacer.
            </>
          }
        />
      )}
    </div>
  );
}
