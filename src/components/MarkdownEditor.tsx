"use client";

import {
  MDXEditor,
  headingsPlugin,
  jsxPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  searchOpen$,
  searchPlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePrefersDark } from "@/lib/theme";
import TaskNode from "@/components/TaskNode";
import { Realm } from "@mdxeditor/gurx";

/* Realm secundario solo para la celda searchOpen$ (Ctrl+K). MDXEditor monta
 * su propio realm interno; este solo publica/lee la celda que comparten
 * ambos realms por identidad de módulo (R12). */
const searchRealm = new Realm();

export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export type EditorSaveState = {
  docId: string | null;
  status: SaveStatus;
};

export type EditorMode = "wysiwyg" | "split";

type Props = {
  /** Id del recurso editado; se informa en cada cambio de estado de guardado. */
  docId: string;
  contentMdx: string;
  mode: EditorMode;
  onSaveStateChange: (s: EditorSaveState) => void;
  /** Persistencia inyectada: el editor no conoce la entidad (technical.md §7). */
  onSave: (contentMdx: string) => Promise<unknown>;
  /** Los documentos aceptan `<Task>`; la descripción de una card no (§8). */
  withTaskComponent?: boolean;
  /**
   * Markdown a insertar en el cursor. Cambia `nonce` para repetir la misma
   * inserción; Ground lo usa para `<Task cardId="…">` (doc-tasks.md R10).
   */
  insertRequest?: { markdown: string; nonce: number } | null;
};

/* -------------------------------------------------------------------------- */
/* Componente embebido <Task> (mdx-editor.md §2: R6–R8, X5–X7)                */
/* -------------------------------------------------------------------------- */

/**
 * Descriptor del único componente del MVP: `<Task cardId="…">`
 * (docs/ground/spec/doc-tasks.md §3, mdx-editor.md §2 R6–R8).
 *
 * El MDX guarda solo `cardId`; el Editor pinta datos vivos de Summit y no
 * permite editar propiedades (X5). Sin JSX libre (X6).
 */
const TASK_DESCRIPTORS = [
  {
    name: "Task",
    kind: "flow" as const,
    props: [{ name: "cardId", type: "string" as const, required: true }],
    Editor: TaskNode,
  },
];

/* -------------------------------------------------------------------------- */
/* Hooks de shortcuts (dentro del Realm de MDXEditor)                         */
/* -------------------------------------------------------------------------- */

/**
 * Ctrl+K abre/cierra el buscador de MDXEditor (R12). Operativo sobre el pane
 * WYSIWYG (montado en ambos modos).
 */
function useToggleSearch() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k") return;
      if (!(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      const open = searchRealm.getValue(searchOpen$);
      searchRealm.pub(searchOpen$, !open);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
}

/**
 * Ctrl+Enter fuerza guardado inmediato (R11). Activo mientras el editor está
 * montado (ambos modos).
 */
function useFlushShortcut(onSave: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") return;
      event.preventDefault();
      onSave();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onSave]);
}

/* -------------------------------------------------------------------------- */

export default function MarkdownEditor({
  docId,
  contentMdx,
  onSaveStateChange,
  onSave,
  mode,
  withTaskComponent = true,
  insertRequest = null,
}: Props) {
  const editorRef = useRef<MDXEditorMethods | null>(null);
  const contentRef = useRef(contentMdx);
  contentRef.current = contentMdx;
  const valueRef = useRef(contentMdx);
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState(contentMdx);
  const [tick, setTick] = useState(0);

  // Reset local al cambiar de recurso (el flush del anterior se hace en el
  // cleanup del useEffect de [docId] más abajo, R13).
  useEffect(() => {
    valueRef.current = contentMdx;
    dirtyRef.current = false;
    setValue(contentMdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const save = useCallback(() => {
    if (valueRef.current === contentRef.current) return;
    const saving = valueRef.current;
    onSaveStateChange({ docId, status: "saving" });
    onSave(saving)
      .then(() => {
        if (contentRef.current === contentRef.current) dirtyRef.current = false;
        onSaveStateChange({ docId, status: "saved" });
      })
      .catch(() => {
        onSaveStateChange({ docId, status: "error" });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, onSave]);

  /* La persistencia llega como prop y puede cambiar de identidad en cada render
   * del padre: los effects guardan un ref al `save` vigente para no re-disparar
   * el autoguardado ni el flush al desmontar (evita bucles de guardado). */
  const saveRef = useRef(save);
  saveRef.current = save;

  // Shortcuts tras la declaración de `save` (R11/R12).
  useToggleSearch();
  useFlushShortcut(save);

  /** Punto único de entrada al valor (WYSIWYG onChange o pane raw). */
  const commit = useCallback(
    (next: string, source: "wysiwyg" | "raw" = "wysiwyg") => {
      valueRef.current = next;
      setValue(next);
      const wasDirty = dirtyRef.current;
      dirtyRef.current = next !== contentRef.current;
      if (dirtyRef.current && !wasDirty) {
        onSaveStateChange({ docId, status: "dirty" });
      } else if (!dirtyRef.current && wasDirty) {
        onSaveStateChange({ docId, status: "idle" });
      }
      setTick((t) => t + 1);
      // Sincronizar el editor WYSIWYG cuando el cambio viene del pane raw.
      if (source === "raw") {
        editorRef.current?.setMarkdown(next);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Autosave: debounce 500 ms (R10).
  useEffect(() => {
    if (!dirtyRef.current) return;
    clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => saveRef.current(), 500);
    return () => clearTimeout(autosaveTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  // Inserción imperativa (doc-tasks.md R10). `insertMarkdown` necesita foco y
  // selección: el botón que la dispara vive fuera del editor, así que se enfoca
  // primero y se inserta al final del contenido.
  useEffect(() => {
    if (!insertRequest) return;
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus(() => editor.insertMarkdown(insertRequest.markdown), {
      defaultSelection: "rootEnd",
      preventScroll: true,
    });
    // Solo el nonce identifica una inserción nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insertRequest?.nonce]);

  // Flush al desmontar / cambiar de recurso (R13).
  useEffect(() => {
    return () => {
      clearTimeout(autosaveTimer.current);
      if (dirtyRef.current) saveRef.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const plugins = useMemo(
    () => [
      headingsPlugin(),
      markdownShortcutPlugin(),
      quotePlugin(),
      jsxPlugin({
        jsxComponentDescriptors: withTaskComponent ? TASK_DESCRIPTORS : [],
      }),
      searchPlugin(),
      toolbarPlugin({
        // Barra vacía: la UI de Path no tiene toolbar propia (spec §1).
        toolbarContents: () => <></>,
      }),
    ],
    [withTaskComponent]
  );

  const isSplit = mode === "split";
  const dark = usePrefersDark();

  return (
    <div
      className={`h-full flex ${
        isSplit ? "flex-row divide-x divide-neutral-200 dark:divide-neutral-700" : "flex-col"
      }`}
    >
      {/* Pane WYSIWYG (siempre montado: WYSIWYG ocupa todo; Split ocupa la mitad) */}
      <div className={isSplit ? "h-full w-1/2 min-w-0" : "h-full w-full"}>
        <MDXEditor
          ref={editorRef}
          markdown={contentMdx}
          plugins={plugins}
          trim={false}
          contentEditableClassName="md-preview"
          className={`mdxeditor-full-height [>.mdxeditor-rich-text-editor]:h-full [>.mdxeditor]:h-full ${
            dark ? "dark" : ""
          }`}
          onChange={(v) => commit(v)}
        />
      </div>

      {/* Pane raw (solo Split): texto MDX con guardado idéntico (R3) */}
      {isSplit && (
        <div className="h-full w-1/2 min-w-0 bg-neutral-50 dark:bg-neutral-900">
          <textarea
            value={value}
            spellCheck={false}
            aria-label="MDX source"
            onChange={(e) => commit(e.target.value, "raw")}
            className="h-full w-full resize-none bg-transparent p-4 font-mono text-sm text-neutral-800 outline-none dark:text-neutral-200"
          />
        </div>
      )}
    </div>
  );
}
