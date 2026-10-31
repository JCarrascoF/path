"use client";

import {
  MDXEditor,
  GenericJsxEditor,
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
import { api, type Document } from "@/lib/api";
import { usePrefersDark } from "@/lib/theme";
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
  doc: Document;
  mode: EditorMode;
  onSaveStateChange: (s: EditorSaveState) => void;
};

/* -------------------------------------------------------------------------- */
/* Componente embebido <Task> (mdx-editor.md §2: R6–R8, X5–X7)                */
/* -------------------------------------------------------------------------- */

/**
 * Descriptor del único componente del MVP: <Task title="…">.
 * Editor: GenericJsxEditor (prop title como texto editable). R7: render puro,
 * sin BD, sin extracción a Summit.
 */
const TASK_DESCRIPTORS = [
  {
    name: "Task",
    kind: "flow" as const,
    props: [{ name: "title", type: "string" as const, required: true }],
    Editor: GenericJsxEditor,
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
  doc,
  mode,
  onSaveStateChange,
}: Props) {
  const editorRef = useRef<MDXEditorMethods | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const valueRef = useRef(doc.contentMdx);
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState(doc.contentMdx);
  const [tick, setTick] = useState(0);

  // Reset local al cambiar de doc (el flush del doc anterior se hace en el
  // cleanup del useEffect de [doc.id] más abajo, R13).
  useEffect(() => {
    valueRef.current = doc.contentMdx;
    dirtyRef.current = false;
    setValue(doc.contentMdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  const save = useCallback(() => {
    const current = docRef.current;
    if (!current || valueRef.current === current.contentMdx) return;
    onSaveStateChange({ docId: current.id, status: "saving" });
    api
      .updateDoc(current.id, { contentMdx: valueRef.current })
      .then((updated) => {
        if (docRef.current?.id === updated.id) {
          dirtyRef.current = false;
          onSaveStateChange({ docId: updated.id, status: "saved" });
        }
      })
      .catch(() => {
        onSaveStateChange({ docId: current.id, status: "error" });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shortcuts tras la declaración de `save` (R11/R12).
  useToggleSearch();
  useFlushShortcut(save);

  /** Punto único de entrada al valor (WYSIWYG onChange o pane raw). */
  const commit = useCallback(
    (next: string, source: "wysiwyg" | "raw" = "wysiwyg") => {
      valueRef.current = next;
      setValue(next);
      const wasDirty = dirtyRef.current;
      dirtyRef.current = next !== docRef.current.contentMdx;
      if (dirtyRef.current && !wasDirty) {
        onSaveStateChange({ docId: docRef.current.id, status: "dirty" });
      } else if (!dirtyRef.current && wasDirty) {
        onSaveStateChange({ docId: docRef.current.id, status: "idle" });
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
    autosaveTimer.current = setTimeout(save, 500);
    return () => clearTimeout(autosaveTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, save]);

  // Flush al desmontar / cambiar de doc (R13).
  useEffect(() => {
    return () => {
      clearTimeout(autosaveTimer.current);
      if (dirtyRef.current) save();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, save]);

  const plugins = useMemo(
    () => [
      headingsPlugin(),
      markdownShortcutPlugin(),
      quotePlugin(),
      jsxPlugin({ jsxComponentDescriptors: TASK_DESCRIPTORS }),
      searchPlugin(),
      toolbarPlugin({
        // Barra vacía: la UI de Path no tiene toolbar propia (spec §1).
        toolbarContents: () => <></>,
      }),
    ],
    []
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
          markdown={doc.contentMdx}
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
