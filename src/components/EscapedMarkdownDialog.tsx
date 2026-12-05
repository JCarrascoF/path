"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useI18n } from "@/lib/i18n";

export type EscapedMarkdownDialogProps = {
  open: boolean;
  mode: "paste" | "document";
  rawText: string;
  processedText: string;
  onConfirmClean: () => void;
  onPasteAsIs?: () => void;
  onCompareInSplit?: () => void;
  onCancel: () => void;
};

/**
 * Confirmation dialog with Processed/Original monospace preview when escaped Markdown
 * is detected on paste (R18) or on document/haze load (R19).
 */
export function EscapedMarkdownDialog({
  open,
  mode,
  rawText,
  processedText,
  onConfirmClean,
  onPasteAsIs,
  onCompareInSplit,
  onCancel,
}: EscapedMarkdownDialogProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<"processed" | "original">("processed");

  const title =
    mode === "paste" ? t("editor.escapedPasteTitle") : t("editor.escapedDocTitle");
  const confirmLabel =
    mode === "paste" ? t("editor.escapedCleanAndPaste") : t("editor.escapedCleanAndApply");

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      ariaLabel={title}
      className="w-[min(40rem,calc(100vw-2rem))] p-5"
    >
      <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
      <p className="mt-1 text-xs text-ink-secondary">{t("editor.escapedDescription")}</p>

      <div className="mt-3 flex items-center gap-1 border-b border-subtle">
        <button
          type="button"
          onClick={() => setTab("processed")}
          aria-pressed={tab === "processed"}
          className={`px-2.5 py-1.5 text-xs font-medium transition-colors ${
            tab === "processed"
              ? "border-b-2 border-accent text-ink-primary"
              : "text-ink-muted hover:text-ink-primary"
          }`}
        >
          {t("editor.escapedTabProcessed")}
        </button>
        <button
          type="button"
          onClick={() => setTab("original")}
          aria-pressed={tab === "original"}
          className={`px-2.5 py-1.5 text-xs font-medium transition-colors ${
            tab === "original"
              ? "border-b-2 border-accent text-ink-primary"
              : "text-ink-muted hover:text-ink-primary"
          }`}
        >
          {t("editor.escapedTabOriginal")}
        </button>
      </div>

      <pre
        data-testid="escaped-markdown-preview"
        className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border border-subtle bg-surface-subtle p-3 font-mono text-xs text-ink-primary"
      >
        {tab === "processed" ? processedText : rawText}
      </pre>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
        >
          {t("editor.escapedCancel")}
        </button>
        {onCompareInSplit && (
          <button
            type="button"
            onClick={onCompareInSplit}
            className="rounded-md border border-default px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
          >
            {t("editor.escapedCompareSplit")}
          </button>
        )}
        {mode === "paste" && onPasteAsIs && (
          <button
            type="button"
            onClick={onPasteAsIs}
            className="rounded-md border border-default px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
          >
            {t("editor.escapedPasteAsIs")}
          </button>
        )}
        <button
          type="button"
          autoFocus
          onClick={onConfirmClean}
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

/**
 * Non-blocking banner shown above the editor when a loaded document/haze
 * appears to contain escaped Markdown (R19).
 */
export function EscapedMarkdownBanner({
  onReview,
  onDismiss,
}: {
  onReview: () => void;
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="status"
      data-testid="escaped-markdown-banner"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-ink-primary"
    >
      <span>{t("editor.escapedDocTitle")}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onReview}
          className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover"
        >
          {t("editor.escapedBannerReview")}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded px-2 py-1 text-xs text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
        >
          {t("editor.escapedBannerDismiss")}
        </button>
      </div>
    </div>
  );
}
