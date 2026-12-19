"use client";

import {
  MDXEditor,
  headingsPlugin,
  imagePlugin,
  linkPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Haze } from "@/lib/api";
import { contentFontStyle, usePrefersDark } from "@/lib/theme";
import { linkPreviewPlugin } from "@/components/LinkPreviewPlugin";
import {
  EscapedMarkdownBanner,
  EscapedMarkdownDialog,
} from "@/components/EscapedMarkdownDialog";
import {
  buildEscapedPasteDialog,
  escapedPastePlugin,
  type EscapedPastePayload,
} from "@/components/EscapedPastePlugin";
import { looksEscaped, unescapeMarkdown } from "@/lib/normalizePastedMarkdown";

/**
 * HazeEditor — WYSIWYG. Mismo set de plugins que Ground, con toolbar vacío
 * (capture.md §1, R2, X1). Sin split (X3).
 */
type Props = {
  haze: Haze | null;
  onSaved: (haze: Haze | null) => void;
  onValueChange?: (value: string) => void;
  onUploadImage?: (file: File) => Promise<string>;
};

const AUTOSAVE_MS = 1000;

export default function HazeEditor({ haze, onSaved, onValueChange, onUploadImage }: Props) {
  const editorRef = useRef<MDXEditorMethods | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [value, setValue] = useState(haze?.contentMdx ?? "");
  const valueRef = useRef(value);
  const hazeRef = useRef(haze);
  hazeRef.current = haze;
  const dirtyRef = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [escapedDocNotice, setEscapedDocNotice] = useState<string | null>(null);
  const [escapedDialog, setEscapedDialog] = useState<{
    mode: "paste" | "document";
    rawText: string;
    processedText: string;
    onConfirmClean: () => void;
    onPasteAsIs?: () => void;
  } | null>(null);

  const escapedDismissKey = (id: string, text: string) =>
    `path.escapedDismissed.haze.${id}:${text.length}:${text.slice(0, 64)}`;

  // Reset local al cambiar de haze (el flush del anterior se hace abajo).
  useEffect(() => {
    const next = haze?.contentMdx ?? "";
    dirtyRef.current = false;
    setValue(next);
    valueRef.current = next;
    editorRef.current?.setMarkdown(next);
    setEscapedDialog(null);
    if (haze?.id && looksEscaped(next)) {
      let dismissed = false;
      try {
        dismissed = localStorage.getItem(escapedDismissKey(haze.id, next)) === "1";
      } catch {
        /* noop */
      }
      setEscapedDocNotice(dismissed ? null : next);
    } else {
      setEscapedDocNotice(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haze?.id]);

  // Foco automático al montar o al cambiar de haze (R1).
  // Se hace con rAF + retry porque MDXEditor (Lexical) monta el contenteditable
  // después de este effect; puede tardar varios frames.
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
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
    };
  }, [haze?.id]);

  // capture.md §6 R22: si el haze actual ya estaba montado (p. ej.
  // router.push("/haze") desde Capture con haze existente), resetear el editor
  // al contenido vacío del haze nuevo (haze === null). El autofocus se
  // re-dispara con el remount forzado por `editorKey` en `HazeCapture.tsx`.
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

  const onUploadImageRef = useRef(onUploadImage);
  onUploadImageRef.current = onUploadImage;
  const onEscapedPasteRef = useRef<(payload: EscapedPastePayload) => void>(() => {});
  onEscapedPasteRef.current = (payload) => {
    setEscapedDialog(
      buildEscapedPasteDialog(
        payload,
        (text) =>
          editorRef.current?.focus(
            () => editorRef.current?.insertMarkdown(text),
            { defaultSelection: "rootEnd" }
          ),
        () => setEscapedDialog(null)
      )
    );
  };

  const plugins = useMemo(
    () => [
      headingsPlugin(),
      linkPlugin(),
      markdownShortcutPlugin(),
      quotePlugin(),
      imagePlugin({
        imageUploadHandler: async (file) => {
          if (!onUploadImageRef.current) {
            throw new Error("Image upload is not configured");
          }
          return onUploadImageRef.current(file);
        },
      }),
      linkPreviewPlugin(),
      escapedPastePlugin({
        onEscapedPaste: (payload) => onEscapedPasteRef.current(payload),
        onRawMarkdownPaste: (markdown) => editorRef.current?.insertMarkdown(markdown),
      }),
      toolbarPlugin({
        // Barra vacía: la UI de Haze no tiene toolbar (capture.md §1, R2).
        toolbarContents: () => <></>,
      }),
    ],
    []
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
      style={contentFontStyle()}
      className="h-full overflow-y-auto"
      onScroll={maybeAutoScroll}
      onKeyUp={maybeAutoScroll}
    >
      {escapedDocNotice !== null && haze?.id && (
        <EscapedMarkdownBanner
          onReview={() => {
            const raw = escapedDocNotice;
            const processed = unescapeMarkdown(raw);
            setEscapedDialog({
              mode: "document",
              rawText: raw,
              processedText: processed,
              onConfirmClean: () => {
                editorRef.current?.setMarkdown(processed);
                onMdxChange(processed);
                setEscapedDocNotice(null);
                setEscapedDialog(null);
              },
            });
          }}
          onDismiss={() => {
            try {
              localStorage.setItem(escapedDismissKey(haze.id, escapedDocNotice), "1");
            } catch {
              /* noop */
            }
            setEscapedDocNotice(null);
          }}
        />
      )}
      <MDXEditor
        ref={editorRef}
        markdown={value}
        plugins={plugins}
        trim={false}
        contentEditableClassName="md-preview"
        className={`mdxeditor-full-height [>.mdxeditor-rich-text-editor]:relative [>.mdxeditor-rich-text-editor]:h-full [>.mdxeditor]:h-full ${
          dark ? "dark" : ""
        }`}
        onChange={onMdxChange}
      />
      {escapedDialog && (
        <EscapedMarkdownDialog
          open
          mode={escapedDialog.mode}
          rawText={escapedDialog.rawText}
          processedText={escapedDialog.processedText}
          onConfirmClean={escapedDialog.onConfirmClean}
          onPasteAsIs={escapedDialog.onPasteAsIs}
          onCancel={() => setEscapedDialog(null)}
        />
      )}
    </div>
  );
}
