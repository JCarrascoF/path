"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import type { AutoTagRunRecord } from "@/lib/api";
import { useAutoTagActivity, useAutoTagInspectorEnabled } from "@/lib/useAutoTagConfigured";
import { useI18n } from "@/lib/i18n";
import { FOCUS_RING } from "@/components/ui/Button";
import { Popover } from "@/components/ui/Popover";

function RunStatusIcon({ status }: { status: AutoTagRunRecord["status"] }) {
  if (status === "running") {
    return (
      <Loader2
        className="h-3 w-3 animate-spin text-accent motion-reduce:animate-none"
        aria-hidden="true"
      />
    );
  }
  if (status === "error") {
    return <AlertCircle className="h-3 w-3 text-danger" aria-hidden="true" />;
  }
  return <CheckCircle2 className="h-3 w-3 text-accent" aria-hidden="true" />;
}

function stepPrefix(run: AutoTagRunRecord, step: "jev" | "llm"): string {
  if (step === "jev") return run.llm ? "1. " : "";
  return run.jev ? "2. → " : "";
}

function AutoTagRunDetail({
  run,
  onBack,
  maxHeightClass,
}: {
  run: AutoTagRunRecord;
  onBack: () => void;
  maxHeightClass: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function handleCopyRun() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(run, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in unsupported contexts.
    }
  }

  return (
    <div className={`${maxHeightClass} space-y-2.5 overflow-y-auto pr-1 text-xs`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          {t("haze.ai.back")}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyRun()}
            data-testid="ai-run-copy-json"
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{copied ? t("haze.ai.copied") : t("haze.ai.copyJson")}</span>
          </button>
          <span className="inline-flex items-center gap-1 text-[10px] tabular-nums text-ink-muted">
            <RunStatusIcon status={run.status} />
            {run.status === "running" ? t("haze.ai.running") : `${run.durationMs}ms`} ·{" "}
            {new Date(run.startedAt).toLocaleTimeString()}
          </span>
        </div>
      </div>

      <div className="rounded-md border border-subtle bg-surface-subtle/50 p-2.5">
        <div className="flex items-center gap-1.5">
          {run.kind && run.kind !== "auto-tag" && (
            <span className="rounded bg-surface-hover px-1 py-0.5 font-mono text-[9px] uppercase text-ink-secondary">
              {run.kind === "suggest-color" ? "color" : "audit"}
            </span>
          )}
          <span className="font-medium text-ink-primary">{run.excerpt || run.hazeId}</span>
        </div>
        {run.reason && <p className="mt-1 text-[11px] text-ink-muted">{run.reason}</p>}
      </div>

      {run.jev && (
        <div className="space-y-1.5 rounded-md border border-subtle bg-surface-subtle/30 p-2.5">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span className="font-medium text-ink-secondary">
              {stepPrefix(run, "jev")}
              {t("haze.ai.jevLabel")}:{" "}
              <span className="font-mono text-ink-primary">{run.jev.model}</span>
              {run.jev.durationMs !== undefined && (
                <span className="ml-1 tabular-nums text-ink-muted">({run.jev.durationMs}ms)</span>
              )}
            </span>
            <span className="tabular-nums">
              {run.jev.protocol} · τ≥{run.jev.thresholdAuto}
            </span>
          </div>
          {run.jev.error ? (
            <p className="text-[11px] text-danger">{run.jev.error}</p>
          ) : run.jev.scores.length === 0 ? (
            <span className="text-[11px] text-ink-muted">
              {run.jev.durationMs === undefined
                ? t("haze.ai.stage.jev")
                : t("haze.ai.noCandidates")}
            </span>
          ) : (
            <div className="flex flex-wrap gap-1">
              {run.jev.scores.map((s) => (
                <span
                  key={s.tagName}
                  className={`rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                    s.selected
                      ? "bg-accent/15 font-medium text-accent"
                      : "bg-surface-hover text-ink-muted"
                  }`}
                >
                  {s.tagName} ({s.probability.toFixed(2)})
                </span>
              ))}
            </div>
          )}
          {run.jev.rawOutput && (
            <div className="pt-1">
              <p className="mb-1 text-[10px] font-medium text-ink-muted">{t("haze.ai.rawResponse")}</p>
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-base/80 p-2 font-mono text-[10px] leading-relaxed text-ink-secondary">
                {run.jev.rawOutput}
              </pre>
            </div>
          )}
          {run.jev.request !== undefined && (
            <div className="pt-1">
              <p className="mb-1 text-[10px] font-medium text-ink-muted">{t("haze.ai.jevRequest")}</p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-base/80 p-2 font-mono text-[10px] leading-relaxed text-ink-secondary">
                {JSON.stringify(run.jev.request, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {run.llm && (
        <div className="space-y-1.5 rounded-md border border-subtle bg-surface-subtle/30 p-2.5">
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span className="font-medium text-ink-secondary">
              {stepPrefix(run, "llm")}
              {t("haze.ai.llmLabel")}:{" "}
              <span className="font-mono text-ink-primary">{run.llm.model}</span>
              {run.llm.durationMs !== undefined && (
                <span className="ml-1 tabular-nums text-ink-muted">({run.llm.durationMs}ms)</span>
              )}
            </span>
            {run.jev && (
              <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent">
                {t("haze.ai.escalated")}
              </span>
            )}
          </div>
          {run.llm.error && <p className="text-[11px] text-danger">{run.llm.error}</p>}
          {run.llm.generatedTags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {run.llm.generatedTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
                >
                  {run.kind === "suggest-color" ? tag : `+${tag}`}
                </span>
              ))}
            </div>
          )}
          {run.llm.rawOutput && (
            <div>
              <p className="mb-1 text-[10px] font-medium text-ink-muted">{t("haze.ai.rawResponse")}</p>
              <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-base/80 p-2 font-mono text-[10px] leading-relaxed text-ink-secondary">
                {run.llm.rawOutput}
              </pre>
            </div>
          )}
          {run.llm.request !== undefined && (
            <div>
              <p className="mb-1 text-[10px] font-medium text-ink-muted">{t("haze.ai.llmRequest")}</p>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-base/80 p-2 font-mono text-[10px] leading-relaxed text-ink-secondary">
                {JSON.stringify(run.llm.request, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AutoTagRunsList({
  recentRuns,
  maxHeightClass,
}: {
  recentRuns: AutoTagRunRecord[];
  maxHeightClass: string;
}) {
  const { t } = useI18n();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const selectedRun = selectedRunId
    ? recentRuns.find((r) => r.id === selectedRunId) ?? null
    : null;

  if (selectedRun) {
    return (
      <AutoTagRunDetail
        run={selectedRun}
        onBack={() => setSelectedRunId(null)}
        maxHeightClass={maxHeightClass}
      />
    );
  }

  if (recentRuns.length === 0) {
    return (
      <p className="py-4 text-center text-xs text-ink-muted">
        {t("haze.ai.empty")}
      </p>
    );
  }

  return (
    <div className={`${maxHeightClass} space-y-2.5 overflow-y-auto pr-1`}>
      {recentRuns.map((run) => (
        <div
          key={run.id}
          role="button"
          tabIndex={0}
          data-testid={`ai-run-${run.hazeId}`}
          onClick={() => setSelectedRunId(run.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSelectedRunId(run.id);
            }
          }}
          className={`cursor-pointer rounded-md border border-subtle bg-surface-subtle/50 p-2 text-xs transition-colors hover:border-default hover:bg-surface-hover/50 ${FOCUS_RING}`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="line-clamp-1 font-medium text-ink-primary">
              {run.kind && run.kind !== "auto-tag" && (
                <span className="mr-1.5 rounded bg-surface-hover px-1 py-0.5 font-mono text-[9px] uppercase text-ink-secondary">
                  {run.kind === "suggest-color" ? "color" : "audit"}
                </span>
              )}
              {run.excerpt || run.hazeId}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] tabular-nums text-ink-muted">
              <RunStatusIcon status={run.status} />
              {run.status === "running" ? "…" : `${run.durationMs}ms`}
              <ChevronRight className="h-3 w-3 text-ink-muted" aria-hidden="true" />
            </span>
          </div>

          {run.reason && (
            <p className="mt-1 text-[11px] text-ink-muted">{run.reason}</p>
          )}

          {run.jev && (
            <div className="mt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-ink-muted">
                <span>
                  {stepPrefix(run, "jev")}
                  {t("haze.ai.jevLabel")}:{" "}
                  <span className="font-mono text-ink-secondary">{run.jev.model}</span>
                  {run.jev.durationMs !== undefined && (
                    <span className="ml-1 tabular-nums">({run.jev.durationMs}ms)</span>
                  )}
                </span>
                <span className="tabular-nums">τ≥{run.jev.thresholdAuto}</span>
              </div>
              {run.jev.error ? (
                <p className="text-[10px] text-danger">{run.jev.error}</p>
              ) : run.jev.scores.length === 0 ? (
                <span className="text-[10px] text-ink-muted">
                  {run.jev.durationMs === undefined
                    ? t("haze.ai.stage.jev")
                    : t("haze.ai.noCandidates")}
                </span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {run.jev.scores.map((s) => (
                    <span
                      key={s.tagName}
                      className={`rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                        s.selected
                          ? "bg-accent/15 font-medium text-accent"
                          : "bg-surface-hover text-ink-muted"
                      }`}
                    >
                      {s.tagName} ({s.probability.toFixed(2)})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {run.llm && (
            <div className="mt-1.5 space-y-1 border-t border-subtle/60 pt-1">
              <div className="flex items-center justify-between text-[10px] text-ink-muted">
                <span>
                  {stepPrefix(run, "llm")}
                  {t("haze.ai.llmLabel")}:{" "}
                  <span className="font-mono text-ink-secondary">{run.llm.model}</span>
                  {run.llm.durationMs !== undefined && (
                    <span className="ml-1 tabular-nums">({run.llm.durationMs}ms)</span>
                  )}
                </span>
                {run.jev && (
                  <span className="rounded bg-accent/10 px-1 py-0.5 text-[9px] text-accent">
                    {t("haze.ai.escalated")}
                  </span>
                )}
              </div>
              {run.llm.error && (
                <p className="text-[10px] text-danger">{run.llm.error}</p>
              )}
              <div className="flex flex-wrap gap-1">
                {run.llm.generatedTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
                  >
                    {run.kind === "suggest-color" ? tag : `+${tag}`}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Discreet toggle button in Haze Overview `FiltersBar` (right side next to `Reordenar`).
 * Visible only when `path_ia` is configured and `inspectorEnabled` is enabled in Settings → IA.
 */
export function AutoTagActivityToggleButton({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const { configured, status } = useAutoTagActivity();
  const inspectorEnabled = useAutoTagInspectorEnabled();

  if (!configured || !inspectorEnabled) return null;

  const isBusy = Boolean(status?.running || status?.reviewRunning);
  const label = t("haze.ai.toggleLogs");

  return (
    <button
      type="button"
      data-testid="overview-ai-activity-btn"
      aria-label={label}
      title={label}
      aria-pressed={open}
      onClick={onToggle}
      className={`relative inline-flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition-colors ${
        open
          ? "border-accent bg-accent/15 text-accent"
          : "border-default bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
      } ${FOCUS_RING}`}
    >
      {isBusy ? (
        <Loader2
          className="h-3.5 w-3.5 animate-spin text-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : (
        <Activity className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Floating AI activity panel positioned in the top-right corner of Overview below `FiltersBar` / `Reordenar`.
 * Visible only when `path_ia` is configured, `inspectorEnabled` is enabled in Settings → IA, and `open` is true.
 * Stays pinned while interacting with cards; closes via toggle button, `×`, or `Esc`.
 */
export function AutoTagActivityPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { configured, status, clearRuns } = useAutoTagActivity();
  const inspectorEnabled = useAutoTagInspectorEnabled();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!configured || !inspectorEnabled || !open) return null;

  const isBusy = Boolean(status?.running || status?.reviewRunning);
  const stageLabel = status?.activeStage
    ? t(`haze.ai.stage.${status.activeStage}`)
    : t("haze.ai.running");
  const recentRuns = status?.recentRuns ?? [];

  return (
    <Popover
      data-testid="overview-ai-activity-popover"
      className="absolute right-3 top-2 z-20 w-[min(22rem,calc(100vw-1.5rem))] p-3 md:right-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-subtle pb-2">
        <span className="text-xs font-semibold text-ink-primary">
          {t("haze.ai.title")}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-ink-muted">
            {isBusy ? stageLabel : t("haze.ai.idle")}
          </span>
          {recentRuns.length > 0 && (
            <button
              type="button"
              onClick={() => void clearRuns()}
              aria-label={t("haze.ai.clearRuns")}
              title={t("haze.ai.clearRuns")}
              className={`rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.cancel")}
            className={`rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AutoTagRunsList recentRuns={recentRuns} maxHeightClass="max-h-72" />
    </Popover>
  );
}
