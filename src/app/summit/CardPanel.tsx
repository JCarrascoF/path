"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Maximize2, Minimize2, X } from "lucide-react";
import MarkdownEditor, { type EditorSaveState } from "@/components/MarkdownEditor";
import TagPicker from "@/components/TagPicker";
import CardComments from "./CardComments";
import { api, type CardComment, type SummitPriority, type SummitTag } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Button, FOCUS_RING } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { AlertBanner } from "@/components/ui/EmptyState";

/** Indicador de guardado del editor (R6). */
const SAVE_LABELS: Record<EditorSaveState["status"], string> = {
  idle: "",
  dirty: "sin guardar",
  saving: "guardando…",
  saved: "guardado",
  error: "error al guardar",
};

const PRIORITY_LABELS: Record<SummitPriority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
};

/** ISO → `YYYY-MM-DD` para `<input type="date">`. */
function toDateInput(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

export type CardDetail = {
  id: string;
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
  intercepted = false,
}: {
  card: CardDetail | null;
  cardId: string;
  /** Documentos de Ground para elegir origen (R10). */
  sourceOptions?: { id: string; title: string; projectName: string }[];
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

  const [title, setTitle] = useState(card?.title ?? "");
  const [dueDate, setDueDate] = useState(toDateInput(card?.dueDate ?? null));
  const [priority, setPriority] = useState<SummitPriority | "">(
    card?.priority ?? ""
  );
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [tagList, setTagList] = useState<SummitTag[]>(card?.tags ?? []);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [sourceDoc, setSourceDoc] = useState(card?.sourceDocument ?? null);
  const [editingSource, setEditingSource] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { t } = useI18n();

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
        setFieldError(e instanceof Error ? e.message : "No se pudo guardar");
      }
    },
    [card]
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
        // Con el selector de tags abierto, Esc lo cierra a él, no al panel.
        if (tagsOpen) return;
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
          aria-label="Card no encontrada"
          className="h-full w-full max-w-md space-y-3 border-l border-subtle bg-surface p-5 shadow-lg"
        >
          <h2 className="text-base font-semibold text-ink-primary">
            Card no encontrada
          </h2>
          <p className="text-sm text-ink-secondary">
            La card <code className="text-xs">{cardId}</code> no existe o fue
            eliminada.
          </p>
          <Button variant="secondary" size="md" onClick={close}>
            Volver al tablero
          </Button>
        </aside>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/30"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Detalle de la card"
        className={`flex h-full w-full flex-col border-l border-subtle bg-surface shadow-lg transition-[max-width] ${
          expanded ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        <header className="flex items-center gap-2 border-b border-subtle px-4 py-3">
          <input
            value={title}
            aria-label="Título de la card"
            placeholder="Sin título"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void saveFields({ title })}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className={`min-w-0 flex-1 rounded border-b border-transparent bg-transparent text-sm font-semibold text-ink-primary placeholder:text-ink-muted focus:border-default ${FOCUS_RING}`}
          />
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
            aria-label="Cerrar detalle"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-xs text-ink-muted">
            {card.completedAt ? "Completada" : "Abierta"}
            {card.archived ? " · Archivada" : ""}
          </p>

          {fieldError && <AlertBanner>{fieldError}</AlertBanner>}

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-ink-secondary">
              Fecha límite
              <Input
                type="date"
                value={dueDate}
                aria-label="Fecha límite"
                onChange={(e) => {
                  const next = e.target.value;
                  setDueDate(next);
                  void saveFields({
                    dueDate: next ? new Date(`${next}T00:00:00Z`).toISOString() : null,
                  });
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-ink-secondary">
              Prioridad
              <Select
                value={priority}
                aria-label="Prioridad"
                onChange={(e) => {
                  const next = e.target.value as SummitPriority | "";
                  setPriority(next);
                  void saveFields({ priority: next === "" ? null : next });
                }}
              >
                <option value="">Sin prioridad</option>
                {(Object.keys(PRIORITY_LABELS) as SummitPriority[]).map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABELS[value]}
                  </option>
                ))}
              </Select>
            </label>
          </div>

          <div className="space-y-1">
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
                          : "No se pudo desvincular el documento"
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
                        : "No se pudo fijar el documento de origen"
                    );
                  }
                }}
                className="max-w-full"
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

          <div className="space-y-1">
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
                    e instanceof Error ? e.message : "No se pudieron guardar los tags"
                  );
                }
              }}
            />
          </div>

          <section className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Descripción
              </h3>
              <span
                aria-live="polite"
                className="text-xs text-ink-muted"
              >
                {SAVE_LABELS[saveState.status]}
              </span>
            </div>
            <div className="min-h-40 rounded-md border border-subtle">
              <MarkdownEditor
                docId={card.id}
                contentMdx={savedDescription}
                mode="wysiwyg"
                withTaskComponent={false}
                onSaveStateChange={setSaveState}
                onSave={async (descriptionMdx) => {
                  await api.updateCard(card.id, { descriptionMdx });
                  setSavedDescription(descriptionMdx);
                }}
              />
            </div>
          </section>

          <CardComments cardId={card.id} initialComments={card.comments} />
        </div>
      </aside>
    </div>
  );
}
