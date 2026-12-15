"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Maximize2, Minimize2, Trash2, X } from "lucide-react";
import MarkdownEditor, { type EditorSaveState } from "@/components/MarkdownEditor";
import AttachmentTray from "@/components/AttachmentTray";
import { useImagePaste } from "@/lib/useImagePaste";
import ConfirmDialog from "@/components/ConfirmDialog";
import TagPicker from "@/components/TagPicker";
import CardComments from "./CardComments";
import { api, type CardComment, type SummitPriority, type SummitTag } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { contentFontStyle } from "@/lib/theme";
import { Badge } from "@/components/ui/Badge";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { AlertBanner } from "@/components/ui/EmptyState";

/** ISO → `YYYY-MM-DD` para `<input type="date">`. */
function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

export type CardDetail = {
  id: string;
  columnId: string;
  title: string;
  descriptionMdx: string;
  priority: "low" | "medium" | "high" | null;
  dueDate: string | null;
  completedAt: string | null;
  archived: boolean;
  sourceDocument: { id: string; title: string } | null;
  tags: { id: string; name: string; color: string | null }[];
  comments: CardComment[];
};

/**
 * Avisa al tablero de que sus datos cambiaron (el panel guarda por API y el
 * tablero está montado detrás). Lo escucha `Board`.
 */
export function notifyBoardChanged() {
  window.dispatchEvent(new Event("summit:board-changed"));
}

/**
 * Panel de detalle sobre el tablero (card-detail.md §1).
 * Se renderiza encima del tablero, que sigue montado detrás (R1), y se cierra
 * con `Esc` o el botón volviendo a `/summit` sin recargar el tablero (R2, R4).
 */
export default function CardPanel({
  card,
  cardId,
  sourceOptions = [],
  columns = [],
  intercepted = false,
}: {
  card: CardDetail | null;
  cardId: string;
  /** Documentos de Ground para elegir origen (R10). */
  sourceOptions?: { id: string; title: string; projectName: string }[];
  /** Columnas del tablero para mover la card sin drag-and-drop (mobile-usability.md R19). */
  columns?: { id: string; name: string }[];
  /** `true` cuando viene de la ruta interceptora (panel abierto desde el tablero). */
  intercepted?: boolean;
}) {
  const router = useRouter();

  // La descripción guardada se actualiza tras cada guardado correcto para que el
  // editor compare contra el último valor persistido (R6).
  const [savedDescription, setSavedDescription] = useState(
    card?.descriptionMdx ?? ""
  );
  const [saveState, setSaveState] = useState<EditorSaveState>({
    docId: null,
    status: "idle",
  });
  const [attachmentsNonce, setAttachmentsNonce] = useState(0);
  const handleCardPaste = useImagePaste({
    entityType: "card",
    entityId: cardId,
    onUploaded: () => setAttachmentsNonce((n) => n + 1),
    onError: (err) => console.error("[CardPanel]", err),
  });

  const [title, setTitle] = useState(card?.title ?? "");
  const [dueDate, setDueDate] = useState(toDateInput(card?.dueDate ?? null));
  const [priority, setPriority] = useState<SummitPriority | "">(
    card?.priority ?? ""
  );
  const [columnId, setColumnId] = useState(card?.columnId ?? "");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [tagList, setTagList] = useState<SummitTag[]>(card?.tags ?? []);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [sourceDoc, setSourceDoc] = useState(card?.sourceDocument ?? null);
  const [editingSource, setEditingSource] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, expanded]);

  /**
   * Guardado de campos: el estado local no se descarta si falla (R12) y el error
   * se muestra en el panel.
   */
  const saveFields = useCallback(
    async (data: {
      title?: string;
      dueDate?: string | null;
      priority?: SummitPriority | null;
    }) => {
      if (!card) return;
      setFieldError(null);
      try {
        await api.updateCard(card.id, data);
        notifyBoardChanged();
      } catch (e) {
        setFieldError(e instanceof Error ? e.message : t("common.errorSave"));
      }
    },
    [card, t]
  );

  // Con rutas interceptoras un slot paralelo conserva su último contenido en
  // navegaciones soft: solo `back()` desmonta el panel y restaura el tablero tal
  // cual estaba (R2, R4). En acceso directo (R3) no hay historial previo del
  // panel, así que se navega a `/summit`.
  const close = () => {
    if (intercepted) router.back();
    else router.push("/summit", { scroll: false });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Con el selector de tags o el diálogo de borrado abiertos, Esc los cierra a ellos, no al panel.
        if (tagsOpen) return;
        if (confirmDelete) {
          setConfirmDelete(false);
          return;
        }
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!card) {
    return (
      <div className="fixed inset-0 z-40 flex justify-end bg-black/30">
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={t("summit.cardNotFound")}
          className="h-full w-full max-w-md space-y-3 border-l border-subtle bg-surface p-5 shadow-lg"
        >
          <h2 className="text-base font-semibold text-ink-primary">
            {t("summit.cardNotFound")}
          </h2>
          <p className="text-sm text-ink-secondary">
            {t("summit.cardNotFoundBody").replace("{id}", cardId)}
          </p>
          <Button variant="secondary" size="md" onClick={close}>
            {t("summit.backToBoard")}
          </Button>
        </aside>
      </div>
    );
  }

  const saveLabels: Record<EditorSaveState["status"], string> = {
    idle: "",
    dirty: t("common.dirty"),
    saving: t("summit.saving"),
    saved: t("summit.saved"),
    error: t("summit.saveError"),
  };

  const priorityOptions: { value: SummitPriority; label: string }[] = [
    { value: "low", label: t("summit.priority.low") },
    { value: "medium", label: t("summit.priority.medium") },
    { value: "high", label: t("summit.priority.high") },
  ];

  return (
    <div
      className="ground-tree-enter fixed inset-0 z-40 flex justify-end bg-black/30"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t("summit.cardDetail")}
        onPaste={handleCardPaste}
        className={`panel-slide-in-right flex h-full w-full flex-col border-l border-subtle bg-surface shadow-lg transition-[max-width] duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] max-md:max-w-none max-md:border-l-0 safe-pb ${
          expanded ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        <header className="flex items-start gap-2 border-b border-subtle px-4 py-3 max-md:pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <textarea
            ref={titleRef}
            rows={1}
            value={title}
            aria-label={t("summit.cardTitle")}
            placeholder={t("summit.cardUntitled")}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void saveFields({ title })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
            style={contentFontStyle()}
            className={`min-w-0 flex-1 resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-1 py-0.5 font-semibold leading-snug text-ink-primary placeholder:text-ink-muted focus:border-default ${FOCUS_RING}`}
          />
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? t("summit.collapsePanel") : t("summit.expandPanel")}
              title={expanded ? t("summit.collapsePanel") : t("summit.expandPanel")}
            >
              {expanded ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={close}
              aria-label={t("summit.closeDetail")}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={card.completedAt ? "success" : "neutral"}>
                {card.completedAt ? t("summit.statusDone") : t("summit.statusOpen")}
              </Badge>
              {card.archived && (
                <Badge variant="warning">{t("summit.archivedBadge")}</Badge>
              )}
            </div>
            <Button
              variant="ghost"
              size="xs"
              disabled={deleting}
              onClick={() => setConfirmDelete(true)}
              className="text-danger hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("summit.deleteCard")}
            </Button>
          </div>

          {fieldError && <AlertBanner>{fieldError}</AlertBanner>}

          <div className="space-y-3.5 rounded-xl border border-subtle bg-surface-subtle/50 p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary">
                {t("summit.dueDate")}
                <Input
                  type="date"
                  value={dueDate}
                  aria-label={t("summit.dueDate")}
                  className="w-full max-md:min-h-11"
                  onChange={(e) => {
                    const next = e.target.value;
                    setDueDate(next);
                    void saveFields({
                      dueDate: next ? new Date(`${next}T00:00:00Z`).toISOString() : null,
                    });
                  }}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary">
                {t("summit.priority")}
                <Select
                  value={priority}
                  aria-label={t("summit.priority")}
                  className="w-full max-md:min-h-11"
                  onChange={(e) => {
                    const next = e.target.value as SummitPriority | "";
                    setPriority(next);
                    void saveFields({ priority: next === "" ? null : next });
                  }}
                >
                  <option value="">{t("summit.noPriority")}</option>
                  {priorityOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </label>
              {columns.length > 0 && (
                <label className="flex flex-col gap-1 text-xs font-medium text-ink-secondary">
                  {t("summit.moveToColumn")}
                  <Select
                    value={columnId}
                    aria-label={t("summit.moveToColumn")}
                    data-testid="card-panel-move-column"
                    className="w-full max-md:min-h-11"
                    onChange={async (e) => {
                      const nextColId = e.target.value;
                      if (!nextColId || nextColId === columnId) return;
                      setColumnId(nextColId);
                      setFieldError(null);
                      try {
                        await api.moveCard(card.id, { columnId: nextColId, position: 0 });
                        notifyBoardChanged();
                      } catch (err) {
                        setFieldError(
                          err instanceof Error ? err.message : t("common.errorSave")
                        );
                      }
                    }}
                  >
                    {columns.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
            </div>

            <div className="space-y-1 border-t border-subtle pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {t("summit.sourceDoc")}
              </h3>
              {sourceDoc && !editingSource ? (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/ground?doc=${sourceDoc.id}`}
                    className={`inline-flex items-center gap-1 rounded text-sm text-link hover:underline ${FOCUS_RING}`}
                  >
                    <span>{sourceDoc.title}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => setEditingSource(true)}
                  >
                    {t("summit.changeSourceDoc")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="text-danger hover:text-danger"
                    onClick={async () => {
                      setFieldError(null);
                      try {
                        await api.updateCard(card.id, { sourceDocumentId: null });
                        notifyBoardChanged();
                        setSourceDoc(null);
                      } catch (error) {
                        setFieldError(
                          error instanceof Error
                            ? error.message
                            : t("summit.errorUnlinkDoc")
                        );
                      }
                    }}
                  >
                    {t("summit.unlinkSourceDoc")}
                  </Button>
                </div>
              ) : (
                <Select
                  value={sourceDoc?.id ?? ""}
                  aria-label={t("summit.sourceDoc")}
                  onChange={async (e) => {
                    const documentId = e.target.value || null;
                    setFieldError(null);
                    try {
                      await api.updateCard(card.id, { sourceDocumentId: documentId });
                      notifyBoardChanged();
                      setSourceDoc(
                        documentId
                          ? sourceOptions.find((doc) => doc.id === documentId) ?? null
                          : null
                      );
                      setEditingSource(false);
                    } catch (error) {
                      setFieldError(
                        error instanceof Error
                          ? error.message
                          : t("summit.errorLinkDoc")
                      );
                    }
                  }}
                  className="w-full max-w-full"
                >
                  <option value="">{t("summit.noSourceDoc")}</option>
                  {sourceOptions.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.projectName} · {doc.title}
                    </option>
                  ))}
                </Select>
              )}
            </div>

            <div className="space-y-1.5 border-t border-subtle pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Tags
              </h3>
              <TagPicker
                selected={tagList}
                open={tagsOpen}
                setOpen={setTagsOpen}
                onChange={async (tagIds) => {
                  // Optimista con los nombres ya conocidos; el servidor confirma los ids.
                  setTagList((current) => current.filter((tag) => tagIds.includes(tag.id)));
                  setFieldError(null);
                  try {
                    const updated = await api.updateCard(card.id, { tagIds });
                    setTagList(updated.tags ?? []);
                    notifyBoardChanged();
                  } catch (e) {
                    setFieldError(
                      e instanceof Error ? e.message : t("summit.errorTags")
                    );
                  }
                }}
              />
            </div>
          </div>

          <section className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {t("summit.description")}
              </h3>
              <span
                aria-live="polite"
                className="text-xs text-ink-muted"
              >
                {saveLabels[saveState.status]}
              </span>
            </div>
            <div className="min-h-40 rounded-lg border border-subtle bg-surface">
              <MarkdownEditor
                docId={card.id}
                contentMdx={savedDescription}
                mode="wysiwyg"
                withTaskComponent={false}
                withSubdocsComponent={false}
                onSaveStateChange={setSaveState}
                onUploadImage={async (file) => {
                  const att = await api.uploadAttachment("card", card.id, file);
                  setAttachmentsNonce((n) => n + 1);
                  notifyBoardChanged();
                  return att.url;
                }}
                onSave={async (descriptionMdx) => {
                  await api.updateCard(card.id, { descriptionMdx });
                  setSavedDescription(descriptionMdx);
                }}
              />
            </div>
          </section>

          <div className="border-t border-subtle pt-4">
            <AttachmentTray
              entityType="card"
              entityId={card.id}
              refreshKey={attachmentsNonce}
              onUploaded={() => notifyBoardChanged()}
              onDeleted={() => notifyBoardChanged()}
            />
          </div>

          <div className="border-t border-subtle pt-4">
            <CardComments cardId={card.id} initialComments={card.comments} />
          </div>
        </div>
      </aside>
      {confirmDelete && (
        <ConfirmDialog
          title={t("summit.deleteCardTitle").replace(
            "{title}",
            title.trim() || t("summit.cardUntitled")
          )}
          body={t("summit.deleteCardBody")}
          confirmLabel={t("haze.confirm")}
          isPending={deleting}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setDeleting(true);
            setFieldError(null);
            try {
              await api.deleteCard(card.id);
              setConfirmDelete(false);
              notifyBoardChanged();
              close();
            } catch (e) {
              setFieldError(e instanceof Error ? e.message : t("summit.saveError"));
              setConfirmDelete(false);
            } finally {
              setDeleting(false);
            }
          }}
        />
      )}
    </div>
  );
}
