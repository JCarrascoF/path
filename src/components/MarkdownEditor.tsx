"use client";

import {
  MDXEditor,
  codeBlockPlugin,
  headingsPlugin,
  imagePlugin,
  jsxPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  searchPlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bold, Code, Italic, Link2, ListTodo, PlusSquare } from "lucide-react";
import { useEditorFontSize, usePrefersDark } from "@/lib/theme";
import { useI18n } from "@/lib/i18n";
import TaskNode from "@/components/TaskNode";
import SubdocsNode from "@/components/SubdocsNode";
import { quickCommandsPlugin } from "@/components/EditorQuickCommands";
import { linkPreviewPlugin } from "@/components/LinkPreviewPlugin";
import { MinimalCodeBlockEditor } from "@/components/MinimalCodeBlockEditor";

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
  /** Los documentos aceptan `<Subdocs />`; la descripción de una card no. */
  withSubdocsComponent?: boolean;
  /**
   * Markdown a insertar en el cursor. Cambia `nonce` para repetir la misma
   * inserción; Ground lo usa para `<Task cardId="…">` (doc-tasks.md R10).
   */
  insertRequest?: { markdown: string; nonce: number } | null;
  onCreateTask?: (selectedText: string) => void;
  onInsertTask?: (selectedText: string) => void;
  onUploadImage?: (file: File) => Promise<string>;
};

/* -------------------------------------------------------------------------- */
/* Componente embebido <Task> (mdx-editor.md §2: R6–R8, X5–X7)                */
/* -------------------------------------------------------------------------- */

/**
 * Descriptor del componente `<Task cardId="…">`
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

/**
 * Descriptor del componente `<Subdocs />` (mdx-editor.md §4 R13): pinta los
 * hijos directos leídos en vivo de `SubdocsContext`.
 */
const SUBDOCS_DESCRIPTORS = [
  {
    name: "Subdocs",
    kind: "flow" as const,
    props: [],
    Editor: SubdocsNode,
  },
];

/* -------------------------------------------------------------------------- */
/* Hooks de shortcuts                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Ctrl/Cmd+Enter y Ctrl/Cmd+S fuerzan guardado inmediato (R11). Activo mientras
 * el editor está montado (ambos modos).
 */
function useFlushShortcut(onSave: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key !== "Enter" && event.key.toLowerCase() !== "s") return;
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
  withSubdocsComponent = true,
  insertRequest = null,
  onCreateTask,
  onInsertTask,
  onUploadImage,
}: Props) {
  const { t } = useI18n();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<MDXEditorMethods | null>(null);
  const [selectionMenu, setSelectionMenu] = useState<{
    top: number;
    left: number;
    text: string;
  } | null>(null);
  const [linkPrompt, setLinkPrompt] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const contentRef = useRef(contentMdx);
  contentRef.current = contentMdx;
  const valueRef = useRef(contentMdx);
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [value, setValue] = useState(contentMdx);
  const [tick, setTick] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);

  // Reset local al cambiar de recurso (el flush del anterior se hace en el
  // cleanup del useEffect de [docId] más abajo, R13).
  useEffect(() => {
    valueRef.current = contentMdx;
    dirtyRef.current = false;
    setValue(contentMdx);
    setParseError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  const save = useCallback(() => {
    if (valueRef.current === contentRef.current) return;
    const saving = valueRef.current;
    onSaveStateChange({ docId, status: "saving" });
    onSave(saving)
      .then(() => {
        if (valueRef.current === saving) dirtyRef.current = false;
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

  // Shortcuts tras la declaración de `save` (R11).
  useFlushShortcut(save);

  // Menú flotante al seleccionar texto dentro del WYSIWYG (mdx-editor.md R10).
  useEffect(() => {
    const updateSelection = () => {
      if (linkPrompt) return;
      const sel = window.getSelection();
      const wrap = wrapperRef.current;
      if (!sel || sel.isCollapsed || !wrap) {
        setSelectionMenu(null);
        return;
      }
      const text = sel.toString().trim();
      if (!text) {
        setSelectionMenu(null);
        return;
      }
      const anchor = sel.anchorNode;
      if (!anchor || !wrap.contains(anchor)) {
        setSelectionMenu(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const wrapRect = wrap.getBoundingClientRect();
      setSelectionMenu({
        top: Math.max(4, rect.top - wrapRect.top - 44),
        left: Math.max(8, Math.min(wrapRect.width - 240, rect.left - wrapRect.left)),
        text,
      });
    };
    document.addEventListener("selectionchange", updateSelection);
    return () => document.removeEventListener("selectionchange", updateSelection);
  }, [linkPrompt]);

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
      // Cualquier edición nueva invalida el aviso de error de parseo anterior.
      setParseError(null);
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
  }, [docId]);

  const onInsertTaskRef = useRef(onInsertTask);
  onInsertTaskRef.current = onInsertTask;
  const onUploadImageRef = useRef(onUploadImage);
  onUploadImageRef.current = onUploadImage;

  const plugins = useMemo(
    () => [
      headingsPlugin(),
      listsPlugin(),
      codeBlockPlugin({
        defaultCodeBlockLanguage: "txt",
        codeBlockEditorDescriptors: [
          {
            priority: 0,
            match: () => true,
            Editor: MinimalCodeBlockEditor,
          },
        ],
      }),
      linkPlugin(),
      imagePlugin({
        imageUploadHandler: async (file) => {
          if (!onUploadImageRef.current) {
            throw new Error("Image upload is not configured");
          }
          return onUploadImageRef.current(file);
        },
      }),
      markdownShortcutPlugin(),
      quotePlugin(),
      tablePlugin(),
      thematicBreakPlugin(),
      jsxPlugin({
        jsxComponentDescriptors: [
          ...(withTaskComponent ? TASK_DESCRIPTORS : []),
          ...(withSubdocsComponent ? SUBDOCS_DESCRIPTORS : []),
        ],
      }),
      searchPlugin(),
      quickCommandsPlugin({
        withTaskComponent,
        withSubdocsComponent,
        onInsertTask: (text) => onInsertTaskRef.current?.(text),
      }),
      linkPreviewPlugin(),
      toolbarPlugin({
        // Barra vacía: la UI de Path no tiene toolbar fija (spec §1).
        toolbarContents: () => <></>,
      }),
    ],
    [withTaskComponent, withSubdocsComponent]
  );

  const isSplit = mode === "split";
  const dark = usePrefersDark();
  const [fontSize] = useEditorFontSize();

  return (
    <div
      ref={wrapperRef}
      style={{ fontSize: `${fontSize}px` }}
      className={`relative h-full flex ${
        isSplit ? "flex-row divide-x divide-border-subtle" : "flex-col"
      }`}
    >
      {selectionMenu && (
        <div
          role="toolbar"
          aria-label={t("ground.toolbarLabel")}
          style={{ top: selectionMenu.top, left: selectionMenu.left }}
          className="absolute z-30 flex items-center gap-0.5 rounded-lg border border-default bg-surface p-1 shadow-lg"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            title="Bold"
            aria-label="Bold"
            onClick={() => document.execCommand("bold")}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Italic"
            aria-label="Italic"
            onClick={() => document.execCommand("italic")}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Code"
            aria-label="Code"
            onClick={() => {
              editorRef.current?.insertMarkdown(`\`${selectionMenu.text}\``);
              setSelectionMenu(null);
            }}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            <Code className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Link"
            aria-label="Link"
            onClick={() => setLinkPrompt((v) => !v)}
            className="rounded p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          {linkPrompt && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (linkUrl.trim()) {
                  editorRef.current?.insertMarkdown(
                    `[${selectionMenu.text}](${linkUrl.trim()})`
                  );
                }
                setLinkUrl("");
                setLinkPrompt(false);
                setSelectionMenu(null);
              }}
              className="ml-1 flex items-center gap-1"
            >
              <input
                autoFocus
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="w-36 rounded border border-default bg-surface-subtle px-1.5 py-0.5 text-xs text-ink-primary"
              />
            </form>
          )}
          {(onCreateTask || onInsertTask) && (
            <span className="mx-1 h-4 w-px bg-border-subtle" aria-hidden="true" />
          )}
          {onCreateTask && (
            <button
              type="button"
              onClick={() => {
                onCreateTask(selectionMenu.text);
                setSelectionMenu(null);
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
            >
              <ListTodo className="h-3.5 w-3.5" />
              <span>{t("ground.createTask")}</span>
            </button>
          )}
          {onInsertTask && (
            <button
              type="button"
              onClick={() => {
                onInsertTask(selectionMenu.text);
                setSelectionMenu(null);
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
            >
              <PlusSquare className="h-3.5 w-3.5" />
              <span>{t("ground.insertTask")}</span>
            </button>
          )}
        </div>
      )}
      {/* Pane WYSIWYG (siempre montado: WYSIWYG ocupa todo; Split ocupa la mitad) */}
      <div
        className={`flex flex-col ${isSplit ? "h-full w-1/2 min-w-0" : "h-full w-full"}`}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (!target) return;
          if (
            target.closest(
              '[contenteditable="true"], button, input, textarea, a, [role="toolbar"], [data-task-title]'
            )
          ) {
            return;
          }
          if (window.getSelection()?.toString()) return;
          editorRef.current?.focus(undefined, { defaultSelection: "rootEnd" });
        }}
      >
        {parseError && (
          <div
            role="alert"
            className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger"
          >
            <p className="font-medium">{t("ground.mdxParseError")}</p>
            <p className="mt-0.5 font-mono opacity-90">{parseError}</p>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <MDXEditor
            key={docId}
            ref={editorRef}
            markdown={contentMdx}
            plugins={plugins}
            trim={false}
            contentEditableClassName="md-preview"
            className={`mdxeditor-full-height [>.mdxeditor-rich-text-editor]:relative [>.mdxeditor-rich-text-editor]:h-full [>.mdxeditor]:h-full ${
              dark ? "dark" : ""
            }`}
            onError={({ error }) => setParseError(error)}
            onChange={(v) => commit(v)}
          />
        </div>
      </div>

      {/* Pane raw (solo Split): texto MDX con guardado idéntico (R3) */}
      {isSplit && (
        <div className="h-full w-1/2 min-w-0 bg-surface-subtle">
          <textarea
            value={value}
            spellCheck={false}
            aria-label="MDX source"
            onChange={(e) => commit(e.target.value, "raw")}
            className="h-full w-full resize-none bg-transparent p-4 font-mono text-[0.9em] text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
          />
        </div>
      )}
    </div>
  );
}
