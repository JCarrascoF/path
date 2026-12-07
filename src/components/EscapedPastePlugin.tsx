"use client";

import { useEffect, useRef } from "react";
import { activeEditor$, addComposerChild$, realmPlugin, useCellValue } from "@mdxeditor/editor";
import { $getSelection, $isRangeSelection } from "lexical";
import { isInsideCode } from "@/components/LinkPreviewPlugin";
import { looksEscaped, looksLikeMarkdown, unescapeMarkdown } from "@/lib/normalizePastedMarkdown";

export type EscapedPastePayload = {
  rawText: string;
  processedText: string;
  insertAsIs: () => void;
};

type PluginParams = {
  onEscapedPaste: (payload: EscapedPastePayload) => void;
  onRawMarkdownPaste?: (markdown: string) => void;
};

const SEMANTIC_HTML_RE =
  /<(?:h[1-6]|ul|ol|li|blockquote|table|thead|tbody|tr|td|th|strong|b|em|i|a|img|hr)\b/i;

function EscapedPasteListener({ onEscapedPaste, onRawMarkdownPaste }: PluginParams) {
  const editor = useCellValue(activeEditor$);
  const callbackRef = useRef(onEscapedPaste);
  callbackRef.current = onEscapedPaste;
  const rawCallbackRef = useRef(onRawMarkdownPaste);
  rawCallbackRef.current = onRawMarkdownPaste;
  const plainPasteUntilRef = useRef(0);

  useEffect(() => {
    if (!editor) return;
    const attach = (rootEl: HTMLElement | null) => {
      if (!rootEl) return undefined;
      const onKeyDown = (event: KeyboardEvent) => {
        if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "v") {
          plainPasteUntilRef.current = Date.now() + 500;
        }
      };
      const onPaste = (event: ClipboardEvent) => {
        if (!event.clipboardData) return;
        if (event.clipboardData.files && event.clipboardData.files.length > 0) return;
        const rawText = event.clipboardData.getData("text/plain");
        if (!rawText) return;

        const forceLiteral = Date.now() <= plainPasteUntilRef.current;
        plainPasteUntilRef.current = 0;

        const isEscaped = looksEscaped(rawText);
        const htmlData = event.clipboardData.types.includes("text/html")
          ? event.clipboardData.getData("text/html")
          : "";
        const hasSemanticHtml = Boolean(htmlData && SEMANTIC_HTML_RE.test(htmlData));
        const isRawMd =
          !forceLiteral &&
          !isEscaped &&
          !hasSemanticHtml &&
          Boolean(rawCallbackRef.current) &&
          looksLikeMarkdown(rawText);

        if (!isEscaped && !isRawMd) return;

        let insideCode = false;
        editor.getEditorState().read(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection) && isInsideCode(selection.anchor.getNode())) {
            insideCode = true;
          }
        });
        if (insideCode) return;

        event.preventDefault();
        event.stopPropagation();

        if (isRawMd) {
          rawCallbackRef.current?.(rawText);
          return;
        }

        const processedText = unescapeMarkdown(rawText);
        callbackRef.current({
          rawText,
          processedText,
          insertAsIs: () => {
            editor.focus(
              () => {
                editor.update(() => {
                  const selection = $getSelection();
                  if ($isRangeSelection(selection)) {
                    selection.insertRawText(rawText);
                  }
                });
              },
              { defaultSelection: "rootEnd" }
            );
          },
        });
      };
      rootEl.addEventListener("keydown", onKeyDown, true);
      rootEl.addEventListener("paste", onPaste, true);
      return () => {
        rootEl.removeEventListener("keydown", onKeyDown, true);
        rootEl.removeEventListener("paste", onPaste, true);
      };
    };

    let detach = attach(editor.getRootElement());
    const unregRoot = editor.registerRootListener((nextRoot) => {
      detach?.();
      detach = attach(nextRoot);
    });
    return () => {
      detach?.();
      unregRoot();
    };
  }, [editor]);

  return null;
}

/**
 * MDXEditor plugin that intercepts plain-text pastes containing escaped Markdown (R18)
 * outside code blocks/inline code and delegates confirmation to the host editor.
 */
export const escapedPastePlugin = realmPlugin<PluginParams>({
  init(realm, params) {
    const Child = () => (
      <EscapedPasteListener
        onEscapedPaste={params?.onEscapedPaste ?? (() => {})}
        onRawMarkdownPaste={params?.onRawMarkdownPaste}
      />
    );
    realm.pub(addComposerChild$, Child);
  },
});

export type EscapedPasteDialogState = {
  mode: "paste";
  rawText: string;
  processedText: string;
  onConfirmClean: (finalText?: string) => void;
  onPasteAsIs: () => void;
};

/**
 * Builds the shared dialog state for escaped-Markdown paste confirmation (R18).
 * `insert` receives the text to insert (clean processed text, optionally adjusted by the review split).
 * `onClose` runs after any confirmation/cancel (clears dialog/review state).
 */
export function buildEscapedPasteDialog(
  payload: EscapedPastePayload,
  insert: (text: string) => void,
  onClose: () => void
): EscapedPasteDialogState {
  return {
    mode: "paste",
    rawText: payload.rawText,
    processedText: payload.processedText,
    onConfirmClean: (finalText?: string) => {
      insert(finalText ?? payload.processedText);
      onClose();
    },
    onPasteAsIs: () => {
      payload.insertAsIs();
      onClose();
    },
  };
}
