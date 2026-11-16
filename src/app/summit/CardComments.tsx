"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { api, type CardComment } from "@/lib/api";

function formatMoment(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

/**
 * Comentarios de la card (card-detail.md R13–R17): texto plano con saltos de
 * línea preservados, orden ascendente, edición en sitio y borrado confirmado.
 */
export default function CardComments({
  cardId,
  initialComments,
}: {
  cardId: string;
  initialComments: CardComment[];
}) {
  const [comments, setComments] = useState<CardComment[]>(
    [...initialComments].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  );
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CardComment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const sortByDate = (list: CardComment[]) =>
    [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const submit = async () => {
    const submitted = draft;
    if (submitted.trim().length === 0) return; // R16
    setIsPending(true);
    setError(null);
    try {
      const created = await api.createComment(cardId, submitted);
      setComments((current) => sortByDate([...current, created]));
      // Solo se limpia el borrador si sigue siendo el que se envió: si la
      // persona ya escribió el siguiente comentario, no se le borra.
      setDraft((current) => (current === submitted ? "" : current));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el comentario");
    } finally {
      setIsPending(false);
    }
  };

  const saveEdit = async (id: string) => {
    if (editDraft.trim().length === 0) return;
    setIsPending(true);
    setError(null);
    try {
      const updated = await api.updateComment(id, editDraft);
      setComments((current) =>
        sortByDate(current.map((c) => (c.id === id ? updated : c)))
      );
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo editar el comentario");
    } finally {
      setIsPending(false);
    }
  };

  const remove = async (id: string) => {
    setIsPending(true);
    setError(null);
    try {
      await api.deleteComment(id);
      setComments((current) => current.filter((c) => c.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo borrar el comentario");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Comentarios
      </h3>

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <ul aria-label="Comentarios" className="space-y-2">
        {comments.length === 0 && (
          <li className="text-xs text-gray-500 dark:text-gray-400">Sin comentarios.</li>
        )}
        {comments.map((comment) => (
          <li
            key={comment.id}
            className="rounded border border-gray-200 dark:border-gray-800 px-2 py-1.5"
          >
            <div className="flex items-center gap-2">
              <time
                dateTime={comment.createdAt}
                className="text-[11px] text-gray-500 dark:text-gray-400"
              >
                {formatMoment(comment.createdAt)}
              </time>
              {editingId === comment.id ? (
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => void saveEdit(comment.id)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="text-xs text-gray-500 dark:text-gray-400 hover:underline"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(comment.id);
                      setEditDraft(comment.body);
                    }}
                    className="text-xs text-gray-600 dark:text-gray-300 hover:underline"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(comment)}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline"
                  >
                    Borrar
                  </button>
                </div>
              )}
            </div>
            {editingId === comment.id ? (
              <textarea
                value={editDraft}
                aria-label="Editar comentario"
                onChange={(e) => setEditDraft(e.target.value)}
                rows={3}
                className="mt-1 w-full text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 whitespace-pre-wrap"
              />
            ) : (
              // Texto plano: sin Markdown ni MDX (R15).
              <p className="mt-1 text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap break-words">
                {comment.body}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="space-y-1">
        <textarea
          value={draft}
          aria-label="Nuevo comentario"
          placeholder="Escribe un comentario…"
          rows={2}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
        />
        <button
          type="button"
          disabled={isPending || draft.trim().length === 0}
          onClick={() => void submit()}
          className="text-xs px-2 py-1 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40"
        >
          Comentar
        </button>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title="Borrar comentario"
          confirmLabel="Borrar"
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            void remove(pendingDelete.id);
            setPendingDelete(null);
          }}
          body="Se eliminará este comentario. Los demás no se modifican."
        />
      )}
    </section>
  );
}
