"use client";

import { useEffect, useState } from "react";
import { MDXEditor, type RealmPlugin } from "@mdxeditor/editor";
import { useI18n } from "@/lib/i18n";

export type EscapedReviewSplitProps = {
  mode: "paste" | "document";
  rawText: string;
  processedText: string;
  plugins: RealmPlugin[];
  dark: boolean;
  onConfirmClean: (finalText: string) => void;
  onPasteAsIs?: () => void;
  onCancel: () => void;
};

/**
 * In-place split review view comparing original escaped text against an editable
 * cleaned result, with a shared Rendered | Raw toggle applied to both panes (R18/R19).
 */
export function EscapedReviewSplit({
  mode,
  rawText,
  processedText,
  plugins,
  dark,
  onConfirmClean,
  onPasteAsIs,
  onCancel,
}: EscapedReviewSplitProps) {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<"rendered" | "raw">("rendered");
  const [draftText, setDraftText] = useState(processedText);

  useEffect(() => {
    setDraftText(processedText);
  }, [processedText]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const confirmLabel =
    mode === "paste" ? t("editor.escapedCleanAndPaste") : t("editor.escapedApplyClean");

  const editorCls = `mdxeditor-full-height [>.mdxeditor-rich-text-editor]:relative [>.mdxeditor-rich-text-editor]:h-full [>.mdxeditor]:h-full ${
    dark ? "dark" : ""
  }`;

  return (
    <div
      data-testid="escaped-review-split"
      className="flex min-h-full w-full flex-1 flex-col"
    >
      <div className="sticky top-0 z-10 bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-ink-primary">
            {t("editor.escapedReviewBanner")}
          </span>
          <div className="flex items-center gap-1 rounded-md border border-subtle bg-surface-subtle p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === "rendered"}
              onClick={() => setViewMode("rendered")}
              className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                viewMode === "rendered"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              {t("editor.escapedViewRendered")}
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "raw"}
              onClick={() => setViewMode("raw")}
              className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                viewMode === "raw"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              {t("editor.escapedViewRaw")}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
          >
            {t("editor.escapedCancel")}
          </button>
          {mode === "paste" && onPasteAsIs && (
            <button
              type="button"
              onClick={onPasteAsIs}
              className="rounded border border-default px-2.5 py-1 text-xs font-medium text-ink-primary hover:bg-surface-hover"
            >
              {t("editor.escapedPasteAsIs")}
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirmClean(draftText)}
            className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
          >
            {confirmLabel}
          </button>
        </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-row divide-x divide-border-subtle">
        {/* Before (Original, read-only) */}
        <div className="flex w-1/2 min-w-0 flex-col bg-surface-subtle">
          <div className="border-b border-subtle px-4 py-1.5 text-xs font-medium text-ink-muted">
            {t("editor.escapedBeforeOriginal")}
          </div>
          {viewMode === "rendered" ? (
            <div data-testid="escaped-review-before-rendered" className="flex-1">
              <MDXEditor
                key={`before-${rawText}`}
                markdown={rawText}
                readOnly
                plugins={plugins}
                trim={false}
                contentEditableClassName="md-preview"
                className={editorCls}
              />
            </div>
          ) : (
            <pre
              data-testid="escaped-review-before"
              className="flex-1 whitespace-pre-wrap break-words p-4 font-mono text-[0.9em] text-ink-primary"
            >
              {rawText}
            </pre>
          )}
        </div>

        {/* After (Clean, editable) */}
        <div className="flex w-1/2 min-w-0 flex-col bg-surface">
          <div className="border-b border-subtle px-4 py-1.5 text-xs font-medium text-ink-muted">
            {t("editor.escapedAfterClean")}
          </div>
          {viewMode === "rendered" ? (
            <div data-testid="escaped-review-rendered" className="flex-1">
              <MDXEditor
                key={`after-rendered-${processedText}`}
                markdown={draftText}
                plugins={plugins}
                trim={false}
                contentEditableClassName="md-preview"
                className={editorCls}
                onChange={setDraftText}
              />
            </div>
          ) : (
            <textarea
              data-testid="escaped-review-markdown"
              value={draftText}
              spellCheck={false}
              aria-label={t("editor.escapedAfterClean")}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") e.currentTarget.blur();
              }}
              className="min-h-64 flex-1 resize-none bg-transparent p-4 font-mono text-[0.9em] text-ink-primary [field-sizing:content] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            />
          )}
        </div>
      </div>
    </div>
  );
}
