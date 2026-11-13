"use client";

import {
  MDXEditor,
  headingsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Haze } from "@/lib/api";
import { usePrefersDark } from "@/lib/theme";

/**
 * HazeEditor — WYSIWYG. Mismo set de plugins que Ground, con toolbar vacío
 * (haze-view.md §R2, X1). Sin split (X3).
 */
type Props = {
  haze: Haze | null;
  onSaved: (haze: Haze | null) => void;
  onValueChange?: (value: string) => void;
};

const AUTOSAVE_MS = 1000;

export default function HazeEditor({ haze, onSaved, onValueChange }: Props) {
  const editorRef = useRef<MDXEditorMethods | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [value, setValue] = useState(haze?.contentMdx ?? "");
  const valueRef = useRef(value);
  const hazeRef = useRef(haze);
  hazeRef.current = haze;
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [focused, setFocused] = useState(false);

  // Reset local al cambiar de haze (el flush del anterior se hace abajo).
  useEffect(() => {
    const next = haze?.contentMdx ?? "";
    dirtyRef.current = false;
    setValue(next);
    valueRef.current = next;
    editorRef.current?.setMarkdown(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haze?.id]);

  // Foco automático al montar o al cambiar de haze (R1).
  // Se hace con rAF + retry porque MDXEditor (Lexical) monta el contenteditable
  // después de este effect; puede tardar varios frames.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const attempt = (retries = 10) => {
      if (cancelled) return;
      const el = scrollRef.current?.querySelector<HTMLElement>("[contenteditable=true]");
      if (el) {
        el.focus();
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      } else if (retries > 0) {
        raf = requestAnimationFrame(() => attempt(retries - 1));
      }
    };
    attempt();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haze?.id]);

  // haze-capture-overlay.md R35: si el haze actual ya estaba montado (p. ej.
  // router.push("/haze") desde Capture con haze existente), resetear el editor
  // al contenido vacío del haze nuevo (haze === null). El autofocus se
  // re-dispara con el remount forzado por `editorKey` en el page.tsx.
  useEffect(() => {
    if (haze !== null) return;
    const next = "";
    dirtyRef.current = false;
    setValue(next);
    valueRef.current = next;
    editorRef.current?.setMarkdown(next);
  }, [haze]);
  const save = useCallback(async () => {
    const h = hazeRef.current;
    const next = valueRef.current;
    if (h) {
      if (next === h.contentMdx) return;
      try {
        const updated = await api.updateHaze(h.id, { contentMdx: next });
        dirtyRef.current = false;
        onSaved(updated);
      } catch {
        /* noop */
      }
    } else {
      if (next.length === 0) return; // haze vacío no existe en la DB (R3)
      try {
        const created = await api.createHaze({ contentMdx: next });
        dirtyRef.current = false;
        onSaved(created);
      } catch {
        /* noop */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave: debounce 1s.
  useEffect(() => {
    if (!dirtyRef.current) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      save();
    }, AUTOSAVE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Flush on unload / visibilitychange.
  useEffect(() => {
    const flush = () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      if (dirtyRef.current) save();
    };
    window.addEventListener("beforeunload", flush);
    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save]);

  // Auto-scroll solo si el caret está en el 80% inferior (R12, X10).
  const maybeAutoScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(false);
    const rect = range.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const caretTop = rect.top - elRect.top + el.scrollTop;
    const viewportH = el.clientHeight;
    if (caretTop > viewportH * 0.8) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const plugins = useMemo(
    () => [
      headingsPlugin(),
      markdownShortcutPlugin(),
      quotePlugin(),
      toolbarPlugin({
        // Barra vacía: la UI de Haze no tiene toolbar (haze-view.md §R2).
        toolbarContents: () => <></>,
      }),
    ],
    []
  );

  // H13: `Enter` en el editor = Save (R3, X2). Ctrl+K no funciona (X2).
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        void save();
      }
    },
    [save]
  );

  const onMdxChange = useCallback(
    (markdown: string) => {
      setValue(markdown);
      valueRef.current = markdown;
      dirtyRef.current = true;
      onValueChange?.(markdown);
    },
    [onValueChange]
  );

  const dark = usePrefersDark();

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto"
      onScroll={maybeAutoScroll}
      onKeyUp={maybeAutoScroll}
      onKeyDown={onKeyDown}
    >
      <MDXEditor
        ref={editorRef}
        markdown={value}
        plugins={plugins}
        trim={false}
        contentEditableClassName="md-preview"
        className={`mdxeditor-full-height [>.mdxeditor-rich-text-editor]:h-full [>.mdxeditor]:h-full ${
          dark ? "dark" : ""
        }`}
        onChange={onMdxChange}
      />
    </div>
  );
}
