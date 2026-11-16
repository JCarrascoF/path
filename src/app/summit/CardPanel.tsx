"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MarkdownEditor, { type EditorSaveState } from "@/components/MarkdownEditor";
import TagPicker from "@/components/TagPicker";
import CardComments from "./CardComments";
import { api, type CardComment, type SummitPriority, type SummitTag } from "@/lib/api";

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
      <div className="fixed inset-0 bg-black/30 z-40 flex justify-end">
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Card no encontrada"
          className="w-full max-w-md h-full bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 p-5 space-y-3"
        >
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Card no encontrada
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            La card <code className="text-xs">{cardId}</code> no existe o fue
            eliminada.
          </p>
          <button
            type="button"
            onClick={close}
            className="text-sm px-3 py-1.5 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            Volver al tablero
          </button>
        </aside>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 bg-black/30 z-40 flex justify-end"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Detalle de la card"
        className="w-full max-w-md h-full bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 flex flex-col"
      >
        <header className="flex items-center gap-2 px-4 py-3 border-b border-gray-200 dark:border-gray-800">
          <input
            value={title}
            aria-label="Título de la card"
            placeholder="Sin título"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => void saveFields({ title })}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="flex-1 min-w-0 text-sm font-semibold bg-transparent text-gray-900 dark:text-gray-100 outline-none border-b border-transparent focus:border-gray-300 dark:focus:border-gray-700"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar detalle"
            className="text-sm px-2 py-1 rounded text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            ✕
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {card.completedAt ? "Completada" : "Abierta"}
            {card.archived ? " · Archivada" : ""}
          </p>

          {fieldError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {fieldError}
            </p>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-gray-600 dark:text-gray-300">
              Fecha límite
              <input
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
                className="text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-600 dark:text-gray-300">
              Prioridad
              <select
                value={priority}
                aria-label="Prioridad"
                onChange={(e) => {
                  const next = e.target.value as SummitPriority | "";
                  setPriority(next);
                  void saveFields({ priority: next === "" ? null : next });
                }}
                className="text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1"
              >
                <option value="">Sin prioridad</option>
                {(Object.keys(PRIORITY_LABELS) as SummitPriority[]).map((value) => (
                  <option key={value} value={value}>
                    {PRIORITY_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Documento de origen
            </h3>
            {sourceDoc ? (
              // Enlace profundo al documento (navigation.md R7): misma pestaña.
              <a
                href={`/ground?doc=${sourceDoc.id}`}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                {sourceDoc.title} ↗
              </a>
            ) : (
              <select
                value=""
                aria-label="Documento de origen"
                onChange={async (e) => {
                  const documentId = e.target.value;
                  if (!documentId) return;
                  setFieldError(null);
                  try {
                    await api.updateCard(card.id, { sourceDocumentId: documentId });
                    notifyBoardChanged();
                    setSourceDoc(
                      sourceOptions.find((doc) => doc.id === documentId) ?? null
                    );
                  } catch (error) {
                    setFieldError(
                      error instanceof Error
                        ? error.message
                        : "No se pudo fijar el documento de origen"
                    );
                  }
                }}
                className="text-sm rounded border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 max-w-full"
              >
                <option value="">Sin documento de origen</option>
                {sourceOptions.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.projectName} · {doc.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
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
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Descripción
              </h3>
              <span
                aria-live="polite"
                className="text-xs text-gray-500 dark:text-gray-400"
              >
                {SAVE_LABELS[saveState.status]}
              </span>
            </div>
            <div className="min-h-40 rounded border border-gray-200 dark:border-gray-800">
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
