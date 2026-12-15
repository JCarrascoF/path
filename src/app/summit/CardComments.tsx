"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { api, type CardComment } from "@/lib/api";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Input";
import { AlertBanner } from "@/components/ui/EmptyState";
import { useI18n } from "@/lib/i18n";
import { contentFontStyle } from "@/lib/theme";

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
  const { t } = useI18n();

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
      setError(e instanceof Error ? e.message : t("summit.errorCommentSave"));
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
      setError(e instanceof Error ? e.message : t("summit.errorCommentEdit"));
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
      setError(e instanceof Error ? e.message : t("summit.errorCommentDelete"));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
        {t("summit.commentsLabel")}
      </h3>

      {error && <AlertBanner>{error}</AlertBanner>}

      <ul aria-label={t("summit.commentsLabel")} className="space-y-2">
        {comments.length === 0 && (
          <li className="text-xs text-ink-muted">{t("summit.commentsEmpty")}</li>
        )}
        {comments.map((comment) => (
          <li
            key={comment.id}
            className="rounded-md border border-subtle px-2 py-1.5"
          >
            <div className="flex items-center gap-2">
              <time
                dateTime={comment.createdAt}
                className="text-[11px] text-ink-muted"
              >
                {formatMoment(comment.createdAt)}
              </time>
              {editingId === comment.id ? (
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => void saveEdit(comment.id)}
                    className={`rounded text-xs text-link hover:underline ${FOCUS_RING}`}
                  >
                    {t("summit.commentSave")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className={`rounded text-xs text-ink-muted hover:underline ${FOCUS_RING}`}
                  >
                    {t("common.cancel")}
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
                    className={`rounded text-xs text-ink-secondary hover:underline ${FOCUS_RING}`}
                  >
                    {t("summit.commentEditBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(comment)}
                    className={`rounded text-xs text-danger hover:underline ${FOCUS_RING}`}
                  >
                    {t("summit.commentDeleteBtn")}
                  </button>
                </div>
              )}
            </div>
            {editingId === comment.id ? (
              <Textarea
                value={editDraft}
                aria-label={t("summit.commentEdit")}
                onChange={(e) => setEditDraft(e.target.value)}
                rows={3}
                className="mt-1 w-full whitespace-pre-wrap"
              />
            ) : (
              // Texto plano: sin Markdown ni MDX (R15).
              <p
                style={contentFontStyle()}
                className="mt-1 whitespace-pre-wrap break-words text-ink-primary"
              >
                {comment.body}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="space-y-1">
        <Textarea
          value={draft}
          aria-label={t("summit.commentNew")}
          placeholder={t("summit.commentPlaceholder")}
          rows={2}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full"
        />
        <Button
          variant="secondary"
          size="xs"
          disabled={isPending || draft.trim().length === 0}
          onClick={() => void submit()}
        >
          {t("summit.commentSubmit")}
        </Button>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title={t("summit.commentDeleteTitle")}
          confirmLabel={t("summit.commentDeleteBtn")}
          isPending={isPending}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            void remove(pendingDelete.id);
            setPendingDelete(null);
          }}
          body={t("summit.commentDeleteBody")}
        />
      )}
    </section>
  );
}
