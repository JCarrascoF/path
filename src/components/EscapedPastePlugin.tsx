"use client";

import { useEffect, useRef } from "react";
import { activeEditor$, addComposerChild$, realmPlugin, useCellValue } from "@mdxeditor/editor";
import { $getSelection, $isRangeSelection } from "lexical";
import { isInsideCode } from "@/components/LinkPreviewPlugin";
import { looksEscaped, unescapeMarkdown } from "@/lib/normalizePastedMarkdown";

export type EscapedPastePayload = {
  rawText: string;
  processedText: string;
  insertAsIs: () => void;
};

type PluginParams = {
  onEscapedPaste: (payload: EscapedPastePayload) => void;
};

function EscapedPasteListener({ onEscapedPaste }: PluginParams) {
  const editor = useCellValue(activeEditor$);
  const callbackRef = useRef(onEscapedPaste);
  callbackRef.current = onEscapedPaste;

  useEffect(() => {
    if (!editor) return;
    const attach = (rootEl: HTMLElement | null) => {
      if (!rootEl) return undefined;
      const onPaste = (event: ClipboardEvent) => {
        if (!event.clipboardData) return;
        if (event.clipboardData.files && event.clipboardData.files.length > 0) return;
        const rawText = event.clipboardData.getData("text/plain");
        if (!rawText || !looksEscaped(rawText)) return;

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
      rootEl.addEventListener("paste", onPaste, true);
      return () => rootEl.removeEventListener("paste", onPaste, true);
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
      <EscapedPasteListener onEscapedPaste={params?.onEscapedPaste ?? (() => {})} />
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
