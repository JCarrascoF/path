"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, HardDrive, Search, Trash2, X } from "lucide-react";
import {
  api,
  type AutoTagStatus,
  type HfInspectedFile,
  type ModelDownloadRecord,
} from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIdx]}`;
}

type LocalModelsManagerProps = {
  onAssignModel: (target: "jev" | "llm", modelName: string) => void;
};

export function LocalModelsManager({ onAssignModel }: LocalModelsManagerProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [repoInput, setRepoInput] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [inspectedRepo, setInspectedRepo] = useState<string | null>(null);
  const [inspectedFiles, setInspectedFiles] = useState<HfInspectedFile[]>([]);
  const [inspectWarning, setInspectWarning] = useState<string | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [liveDownloads, setLiveDownloads] = useState<ModelDownloadRecord[] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);

  const prevCompletedRef = useRef<Set<string>>(new Set());

  const { data: localData, refetch: refetchLocal } = useQuery({
    queryKey: ["local-models"],
    queryFn: () => api.getLocalModels(),
    staleTime: 10_000,
    retry: false,
  });

  useEffect(() => {
    const es = new EventSource("/api/auto-tag/stream");
    es.onmessage = (event) => {
      try {
        const status = JSON.parse(event.data) as AutoTagStatus;
        if (!Array.isArray(status.modelDownloads)) return;
        setLiveDownloads(status.modelDownloads);

        const newlyCompleted = status.modelDownloads.some(
          (d) => d.status === "completed" && !prevCompletedRef.current.has(d.basename)
        );
        for (const d of status.modelDownloads) {
          if (d.status === "completed") {
            prevCompletedRef.current.add(d.basename);
          } else {
            prevCompletedRef.current.delete(d.basename);
          }
        }
        if (newlyCompleted) {
          void queryClient.invalidateQueries({ queryKey: ["local-models"] });
        }
      } catch {
        // Ignore malformed SSE payload.
      }
    };
    return () => {
      es.close();
    };
  }, [queryClient]);

  const downloads = liveDownloads ?? localData?.downloads ?? [];
  const localModels = localData?.models ?? [];
  const localBasenames = new Set(localModels.map((m) => m.filename));
  const activeDownloadMap = new Map(
    downloads
      .filter((d) => d.status === "queued" || d.status === "downloading")
      .map((d) => [d.basename, d])
  );

  async function handleInspect() {
    setInspecting(true);
    setInspectError(null);
    setInspectWarning(null);
    setActionError(null);
    try {
      const res = await api.inspectHfRepo(repoInput.trim());
      setInspectedRepo(res.repo);
      setInspectedFiles(res.files);
      setInspectWarning(res.warning);
    } catch (err) {
      setInspectedRepo(null);
      setInspectedFiles([]);
      setInspectError(err instanceof Error ? err.message : "Failed to inspect repository.");
    } finally {
      setInspecting(false);
    }
  }

  async function handleStartDownload(filename: string) {
    if (!inspectedRepo) return;
    setActionError(null);
    try {
      const res = await api.startHfDownload(inspectedRepo, filename);
      setLiveDownloads((prev) => {
        const list = prev ? [...prev] : [];
        const idx = list.findIndex((d) => d.basename === res.download.basename);
        if (idx >= 0) list[idx] = res.download;
        else list.unshift(res.download);
        return list;
      });
      if (res.alreadyExists) {
        void refetchLocal();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to start download.");
    }
  }

  async function handleCancelDownload(basename: string) {
    setActionError(null);
    try {
      await api.cancelHfDownload(basename);
      void refetchLocal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to cancel download.");
    }
  }

  async function handleDeleteLocal(filename: string) {
    setDeletingFile(filename);
    setActionError(null);
    try {
      await api.deleteLocalModel(filename);
      await refetchLocal();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete model.");
    } finally {
      setDeletingFile(null);
    }
  }

  return (
    <div
      data-testid="local-models-manager"
      className="space-y-3 rounded-lg border border-subtle bg-surface-subtle/40 p-3 text-xs"
    >
      <div>
        <div className="font-medium text-ink-primary">{t("settings.pathIa.models.title")}</div>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          {t("settings.pathIa.models.description")}
        </p>
      </div>

      {/* Hugging Face inspect bar */}
      <div className="flex items-center gap-2">
        <Input
          uiSize="xs"
          value={repoInput}
          onChange={(e) => setRepoInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && repoInput.trim() && !inspecting) {
              e.preventDefault();
              void handleInspect();
            }
          }}
          placeholder={t("settings.pathIa.models.repoPlaceholder")}
          className="flex-1"
          aria-label={t("settings.pathIa.models.repoLabel")}
          data-testid="hf-repo-input"
        />
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => void handleInspect()}
          disabled={inspecting || !repoInput.trim()}
          data-testid="hf-inspect-btn"
          className="shrink-0 whitespace-nowrap"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {inspecting
              ? t("settings.pathIa.models.inspecting")
              : t("settings.pathIa.models.inspect")}
          </span>
        </Button>
      </div>

      {inspectError && (
        <p data-testid="hf-inspect-error" className="text-[11px] text-danger">
          {inspectError}
        </p>
      )}

      {inspectWarning && (
        <p
          data-testid="hf-inspect-warning"
          className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300"
        >
          {inspectWarning}
        </p>
      )}

      {inspectedFiles.length > 0 && (
        <div
          data-testid="hf-inspect-results"
          className="max-h-44 space-y-1.5 overflow-y-auto rounded border border-subtle bg-surface-base/60 p-2"
        >
          {inspectedFiles.map((file) => {
            const isLocal = file.alreadyDownloaded || localBasenames.has(file.basename);
            const active = activeDownloadMap.get(file.basename);
            return (
              <div
                key={file.filename}
                data-testid={`hf-file-row-${file.basename}`}
                className="flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-surface-subtle/60"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[11px] text-ink-primary">
                    {file.basename}
                  </div>
                  <div className="text-[10px] text-ink-muted">{formatBytes(file.sizeBytes)}</div>
                </div>
                {isLocal ? (
                  <span
                    data-testid={`hf-file-downloaded-${file.basename}`}
                    className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    {t("settings.pathIa.models.downloaded")}
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    disabled={Boolean(active)}
                    onClick={() => void handleStartDownload(file.filename)}
                    data-testid={`hf-download-btn-${file.basename}`}
                    className="shrink-0"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>{t("settings.pathIa.models.download")}</span>
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Active & recent downloads */}
      {downloads.length > 0 && (
        <div data-testid="model-downloads-list" className="space-y-1.5">
          {downloads.map((dl) => {
            const isActive = dl.status === "queued" || dl.status === "downloading";
            const pctText = dl.percent != null ? `${dl.percent}%` : formatBytes(dl.downloadedBytes);
            return (
              <div
                key={dl.id}
                data-testid={`model-download-item-${dl.basename}`}
                className="rounded border border-subtle bg-surface-base/60 px-2.5 py-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px] text-ink-primary">
                    {dl.basename}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      data-testid={`model-download-status-${dl.basename}`}
                      className="text-[10px] text-ink-secondary"
                    >
                      {t(`settings.pathIa.models.status.${dl.status}`)}
                      {isActive ? ` · ${pctText}` : ""}
                    </span>
                    {isActive && (
                      <button
                        type="button"
                        onClick={() => void handleCancelDownload(dl.basename)}
                        data-testid={`model-download-cancel-${dl.basename}`}
                        className="inline-flex items-center gap-0.5 rounded border border-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary hover:border-danger hover:text-danger"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        <span>{t("settings.pathIa.models.cancel")}</span>
                      </button>
                    )}
                  </div>
                </div>
                {isActive && (
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      data-testid={`model-download-progress-${dl.basename}`}
                      className="h-full bg-accent transition-all"
                      style={{ width: `${dl.percent ?? 15}%` }}
                    />
                  </div>
                )}
                {dl.error && <p className="mt-1 text-[10px] text-danger">{dl.error}</p>}
              </div>
            );
          })}
        </div>
      )}

      {/* Local models on disk */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center gap-1.5 font-medium text-ink-secondary">
          <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t("settings.pathIa.models.localTitle")}</span>
        </div>

        {actionError && (
          <p data-testid="local-models-error" className="text-[11px] text-danger">
            {actionError}
          </p>
        )}

        {localModels.length === 0 ? (
          <p data-testid="local-models-empty" className="text-[11px] text-ink-muted">
            {t("settings.pathIa.models.emptyLocal")}
          </p>
        ) : (
          <div data-testid="local-models-list" className="space-y-1.5">
            {localModels.map((model) => {
              const isDownloading = activeDownloadMap.has(model.filename);
              return (
                <div
                  key={model.filename}
                  data-testid={`local-model-row-${model.filename}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-subtle bg-surface-base/60 px-2.5 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[11px] text-ink-primary">
                      {model.filename}
                    </div>
                    <div className="text-[10px] text-ink-muted">{formatBytes(model.sizeBytes)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onAssignModel("jev", model.filename)}
                      data-testid={`local-model-assign-jev-${model.filename}`}
                    >
                      {t("settings.pathIa.models.useJev")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onAssignModel("llm", model.filename)}
                      data-testid={`local-model-assign-llm-${model.filename}`}
                    >
                      {t("settings.pathIa.models.useLlm")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={isDownloading || deletingFile === model.filename}
                      onClick={() => void handleDeleteLocal(model.filename)}
                      data-testid={`local-model-delete-${model.filename}`}
                      aria-label={`${t("settings.pathIa.models.delete")} ${model.filename}`}
                      className="text-danger hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
