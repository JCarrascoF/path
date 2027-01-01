"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight, Copy, RotateCcw, Save } from "lucide-react";
import { api, type AutoTagConfig } from "@/lib/api";
import { useAutoTagActivity } from "@/lib/useAutoTagConfigured";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { LocalModelsManager } from "@/components/LocalModelsManager";
import { AutoTagRunsList } from "@/app/haze/AutoTagActivityIndicator";

type ProbeState = {
  probing: boolean;
  models: string[];
  error: string | null;
  probed: boolean;
};

const EMPTY_PROBE: ProbeState = {
  probing: false,
  models: [],
  error: null,
  probed: false,
};

export function PathIaSettingsSection({
  footerContainer,
}: {
  footerContainer: HTMLElement | null;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const { data: config } = useQuery({
    queryKey: ["auto-tag-config"],
    queryFn: () => api.getAutoTagConfig(),
    staleTime: 60_000,
    retry: false,
  });

  const [jevEnabled, setJevEnabled] = useState(true);
  const [jevUrl, setJevUrl] = useState("");
  const [jevModel, setJevModel] = useState("");
  const [jevApiKey, setJevApiKey] = useState("");
  const [hasJevApiKey, setHasJevApiKey] = useState(false);
  const [clearJevApiKey, setClearJevApiKey] = useState(false);
  const [jevProtocol, setJevProtocol] = useState<"systemone" | "chat">("systemone");
  const [thresholdAuto, setThresholdAuto] = useState("0.75");
  const [thresholdSuggest, setThresholdSuggest] = useState("0.45");
  const [maxAutoTags, setMaxAutoTags] = useState("3");
  const [llmEnabled, setLlmEnabled] = useState(true);
  const [llmUrl, setLlmUrl] = useState("");
  const [llmModel, setLlmModel] = useState("");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [hasLlmApiKey, setHasLlmApiKey] = useState(false);
  const [clearLlmApiKey, setClearLlmApiKey] = useState(false);
  const [timeoutSec, setTimeoutSec] = useState("180");
  const [reviewEnabled, setReviewEnabled] = useState(false);
  const [reviewIntervalMin, setReviewIntervalMin] = useState("60");
  const [inspectorEnabled, setInspectorEnabled] = useState(false);
  const [debugLogsEnabled, setDebugLogsEnabled] = useState(false);
  const [hfBaseUrl, setHfBaseUrl] = useState("https://huggingface.co");
  const [hfToken, setHfToken] = useState("");
  const [hasHfToken, setHasHfToken] = useState(false);
  const [clearHfToken, setClearHfToken] = useState(false);
  const envLocked = config?.envLocked ?? {};

  const [jevProbe, setJevProbe] = useState<ProbeState>(EMPTY_PROBE);
  const [llmProbe, setLlmProbe] = useState<ProbeState>(EMPTY_PROBE);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [logsCopied, setLogsCopied] = useState(false);
  const { status: autoTagStatus, refresh: refreshAutoTagStatus } = useAutoTagActivity();
  const recentThreeRuns = (autoTagStatus?.recentRuns ?? []).slice(0, 3);

  useEffect(() => {
    if (logsOpen) {
      void refreshAutoTagStatus();
    }
  }, [logsOpen, refreshAutoTagStatus]);

  async function handleCopyRecentLogs() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(recentThreeRuns, null, 2));
      setLogsCopied(true);
      window.setTimeout(() => setLogsCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in unsupported contexts.
    }
  }

  useEffect(() => {
    if (!config) return;
    setJevEnabled(config.jevEnabled ?? true);
    setJevUrl(config.jevUrl ?? "");
    setJevModel(config.jevModel ?? "");
    setJevApiKey("");
    setHasJevApiKey(Boolean(config.hasJevApiKey));
    setClearJevApiKey(false);
    setJevProtocol(config.jevProtocol ?? "systemone");
    setThresholdAuto(String(config.thresholdAuto ?? 0.75));
    setThresholdSuggest(String(config.thresholdSuggest ?? 0.45));
    setMaxAutoTags(String(config.maxAutoTags ?? 3));
    setLlmEnabled(config.llmEnabled ?? true);
    setLlmUrl(config.llmUrl ?? "");
    setLlmModel(config.llmModel ?? "");
    setLlmApiKey("");
    setHasLlmApiKey(Boolean(config.hasLlmApiKey));
    setClearLlmApiKey(false);
    setTimeoutSec(String(Math.round((config.timeoutMs ?? 180_000) / 1000)));
    const interval = config.reviewIntervalMin ?? 0;
    setReviewEnabled(interval > 0);
    setReviewIntervalMin(interval > 0 ? String(interval) : "60");
    setInspectorEnabled(Boolean(config.inspectorEnabled));
    setDebugLogsEnabled(Boolean(config.debugLogsEnabled));
    setHfBaseUrl(config.hfBaseUrl ?? "https://huggingface.co");
    setHfToken("");
    setHasHfToken(Boolean(config.hasHfToken));
    setClearHfToken(false);
  }, [config]);

  async function handleProbe(target: "jev" | "llm") {
    const url = target === "jev" ? jevUrl.trim() : llmUrl.trim();
    const typedKey = target === "jev" ? jevApiKey.trim() : llmApiKey.trim();
    const setProbe = target === "jev" ? setJevProbe : setLlmProbe;
    setProbe({ probing: true, models: [], error: null, probed: false });
    try {
      const res = await api.probeAutoTagModels(url, {
        target,
        ...(typedKey ? { apiKey: typedKey } : {}),
      });
      setProbe({
        probing: false,
        models: res.models ?? [],
        error: res.ok ? null : res.error ?? t("settings.pathIa.noModels"),
        probed: true,
      });
    } catch (err) {
      setProbe({
        probing: false,
        models: [],
        error: err instanceof Error ? err.message : t("settings.pathIa.noModels"),
        probed: true,
      });
    }
  }

  function handleAssignLocalModel(target: "jev" | "llm", modelName: string) {
    if (target === "jev") {
      setJevModel(modelName);
      if (jevUrl.trim()) {
        void handleProbe("jev");
      }
    } else {
      setLlmModel(modelName);
      if (llmUrl.trim()) {
        void handleProbe("llm");
      }
    }
  }

  async function syncCache(next: AutoTagConfig) {
    queryClient.setQueryData(["auto-tag-config"], next);
    await queryClient.invalidateQueries({ queryKey: ["auto-tag-config"] });
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);
    try {
      const parsedThresholdAuto = Number(thresholdAuto);
      const parsedThresholdSuggest = Number(thresholdSuggest);
      const parsedMaxAutoTags = Number(maxAutoTags);
      const parsedTimeoutSec = Number(timeoutSec);
      const parsedReviewIntervalMin = Number(reviewIntervalMin);

      const next = await api.updateAutoTagConfig({
        jevEnabled,
        jevUrl: jevUrl.trim(),
        jevModel: jevModel.trim(),
        ...(jevApiKey.trim()
          ? { jevApiKey: jevApiKey.trim() }
          : clearJevApiKey
            ? { jevApiKey: "" }
            : {}),
        jevProtocol,
        llmEnabled,
        llmUrl: llmUrl.trim(),
        llmModel: llmModel.trim(),
        ...(llmApiKey.trim()
          ? { llmApiKey: llmApiKey.trim() }
          : clearLlmApiKey
            ? { llmApiKey: "" }
            : {}),
        ...(Number.isFinite(parsedThresholdAuto) ? { thresholdAuto: parsedThresholdAuto } : {}),
        ...(Number.isFinite(parsedThresholdSuggest)
          ? { thresholdSuggest: parsedThresholdSuggest }
          : {}),
        ...(Number.isFinite(parsedMaxAutoTags) ? { maxAutoTags: parsedMaxAutoTags } : {}),
        ...(Number.isFinite(parsedTimeoutSec)
          ? { timeoutMs: Math.round(parsedTimeoutSec * 1000) }
          : {}),
        ...(!envLocked.reviewIntervalMin
          ? {
              reviewIntervalMin: reviewEnabled
                ? Math.max(1, Number.isFinite(parsedReviewIntervalMin) ? Math.round(parsedReviewIntervalMin) : 60)
                : 0,
            }
          : {}),
        inspectorEnabled,
        ...(!envLocked.debugLogsEnabled ? { debugLogsEnabled } : {}),
        ...(!envLocked.hfBaseUrl ? { hfBaseUrl: hfBaseUrl.trim() } : {}),
        ...(!envLocked.hfToken
          ? hfToken.trim()
            ? { hfToken: hfToken.trim() }
            : clearHfToken
              ? { hfToken: "" }
              : {}
          : {}),
      });
      await syncCache(next);
      setFeedback({ type: "ok", text: t("settings.pathIa.saved") });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.pathIa.saveError"),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setFeedback(null);
    try {
      const next = await api.resetAutoTagConfig();
      setJevProbe(EMPTY_PROBE);
      setLlmProbe(EMPTY_PROBE);
      await syncCache(next);
      setFeedback({ type: "ok", text: t("settings.pathIa.resetDone") });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.pathIa.resetError"),
      });
    } finally {
      setResetting(false);
    }
  }

  const jevTrimmed = jevUrl.trim();
  const llmTrimmed = llmUrl.trim();
  const jevActive =
    jevEnabled &&
    Boolean(jevTrimmed) &&
    !(Boolean(llmTrimmed) && jevTrimmed === llmTrimmed && !jevModel.trim());
  const llmActive = llmEnabled && Boolean(llmTrimmed);
  const flowStatusKey =
    jevActive && llmActive
      ? "settings.pathIa.flow.both"
      : !jevActive && llmActive
        ? "settings.pathIa.flow.llmOnly"
        : jevActive && !llmActive
          ? "settings.pathIa.flow.jevOnly"
          : "settings.pathIa.flow.off";

  return (
    <div data-testid="settings-path-ia-section">
      <div className="mb-1 text-sm font-medium text-ink-primary">
        {t("settings.pathIa.title")}
      </div>
      <p className="mb-3 text-xs text-ink-muted">{t("settings.pathIa.description")}</p>

      <div
        data-testid="path-ia-flow-status"
        className={`mb-4 rounded-md border px-3 py-2 text-xs ${
          jevActive || llmActive
            ? "border-subtle bg-surface-subtle/60 text-ink-secondary"
            : "border-subtle bg-surface-muted/30 text-ink-muted"
        }`}
      >
        {t(flowStatusKey)}
      </div>

      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Jev Column */}
          <div className="space-y-2.5 rounded-lg border border-subtle bg-surface-subtle/40 p-3">
          <div className="flex items-start justify-between gap-2 border-b border-subtle pb-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                <span>{t("settings.pathIa.jevTitle")}</span>
                <span
                  data-testid="path-ia-jev-status-badge"
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                    jevActive
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-surface-hover text-ink-muted"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      jevActive ? "bg-emerald-500" : "bg-ink-muted/60"
                    }`}
                  />
                  {jevActive
                    ? t("settings.pathIa.statusActive")
                    : t("settings.pathIa.statusInactive")}
                </span>
              </div>
              <p className="text-[11px] text-ink-muted">{t("settings.pathIa.jevDesc")}</p>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={jevEnabled}
                onChange={(e) => setJevEnabled(e.target.checked)}
                aria-label={t("settings.pathIa.jevEnabled")}
                data-testid="path-ia-jev-enabled"
                className="h-3.5 w-3.5 rounded border-default accent-accent"
              />
              <span>{t("settings.pathIa.jevEnabled")}</span>
            </label>
          </div>
          <div className={`space-y-2.5 transition-opacity ${jevEnabled ? "" : "opacity-60"}`}>
            <label className="block text-ink-secondary" htmlFor="path-ia-jev-url">
              {t("settings.pathIa.jevUrl")}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="path-ia-jev-url"
                uiSize="xs"
                value={jevUrl}
                onChange={(e) => setJevUrl(e.target.value)}
                placeholder="http://ai:8080"
                className="flex-1"
                aria-label={t("settings.pathIa.jevUrl")}
                data-testid="path-ia-jev-url"
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => void handleProbe("jev")}
                disabled={jevProbe.probing || !jevUrl.trim()}
                data-testid="path-ia-jev-probe"
                className="shrink-0 whitespace-nowrap"
              >
                {jevProbe.probing ? t("settings.pathIa.probing") : t("settings.pathIa.probeModels")}
              </Button>
            </div>
            {jevProbe.probed && (
              <div className="pt-1">
                {jevProbe.error ? (
                  <p className="text-[11px] text-danger">{jevProbe.error}</p>
                ) : jevProbe.models.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">{t("settings.pathIa.noModels")}</p>
                ) : (
                  <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto pr-1">
                    {jevProbe.models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setJevModel(m)}
                        data-testid="path-ia-jev-model-option"
                        className={`rounded border px-1.5 py-0.5 text-[11px] transition-colors ${
                          jevModel === m
                            ? "border-accent bg-accent/10 text-ink-primary font-medium"
                            : "border-subtle bg-surface-subtle text-ink-secondary hover:border-default"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Jev Model + Protocol */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-ink-secondary">
            <span className="block">{t("settings.pathIa.jevModel")}</span>
            <Input
              uiSize="xs"
              value={jevModel}
              onChange={(e) => setJevModel(e.target.value)}
              placeholder="qwen3.5-0.8b-jev"
              className="w-full"
              aria-label={t("settings.pathIa.jevModel")}
              data-testid="path-ia-jev-model"
            />
          </label>
          <label className="space-y-1 text-ink-secondary">
            <span className="block">{t("settings.pathIa.jevProtocol")}</span>
            <Select
              uiSize="xs"
              value={jevProtocol}
              onChange={(e) => setJevProtocol(e.target.value as "systemone" | "chat")}
              className="w-full"
              aria-label={t("settings.pathIa.jevProtocol")}
              data-testid="path-ia-jev-protocol"
            >
              <option value="systemone">systemone</option>
              <option value="chat">chat</option>
            </Select>
          </label>
        </div>

        {/* Jev API Key */}
        <label className="block space-y-1 text-ink-secondary">
          <span className="block">{t("settings.pathIa.jevApiKey")}</span>
          <div className="flex items-center gap-1.5">
            <Input
              uiSize="xs"
              type="password"
              autoComplete="off"
              value={jevApiKey}
              onChange={(e) => {
                setJevApiKey(e.target.value);
                if (e.target.value) setClearJevApiKey(false);
              }}
              placeholder={
                hasJevApiKey && !clearJevApiKey
                  ? t("settings.pathIa.apiKeyConfigured")
                  : t("settings.pathIa.apiKeyPlaceholder")
              }
              className="flex-1"
              aria-label={t("settings.pathIa.jevApiKey")}
              data-testid="path-ia-jev-api-key"
            />
            {hasJevApiKey && !clearJevApiKey && !jevApiKey && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setClearJevApiKey(true)}
                data-testid="path-ia-jev-api-key-clear"
              >
                {t("settings.pathIa.clearApiKey")}
              </Button>
            )}
          </div>
        </label>

        {/* Thresholds + maxAutoTags */}
        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1 text-ink-secondary">
            <span className="block truncate">{t("settings.pathIa.thresholdAuto")}</span>
            <Input
              uiSize="xs"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={thresholdAuto}
              onChange={(e) => setThresholdAuto(e.target.value)}
              className="w-full"
              aria-label={t("settings.pathIa.thresholdAuto")}
            />
          </label>
          <label className="space-y-1 text-ink-secondary">
            <span className="block truncate">{t("settings.pathIa.thresholdSuggest")}</span>
            <Input
              uiSize="xs"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={thresholdSuggest}
              onChange={(e) => setThresholdSuggest(e.target.value)}
              className="w-full"
              aria-label={t("settings.pathIa.thresholdSuggest")}
            />
          </label>
          <label className="space-y-1 text-ink-secondary">
            <span className="block truncate">{t("settings.pathIa.maxAutoTags")}</span>
            <Input
              uiSize="xs"
              type="number"
              min={1}
              max={10}
              step={1}
              value={maxAutoTags}
              onChange={(e) => setMaxAutoTags(e.target.value)}
              className="w-full"
              aria-label={t("settings.pathIa.maxAutoTags")}
            />
          </label>
        </div>
        </div>
        </div>

        {/* LLM Column */}
        <div className="space-y-2.5 rounded-lg border border-subtle bg-surface-subtle/40 p-3">
          <div className="flex items-start justify-between gap-2 border-b border-subtle pb-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
                <span>{t("settings.pathIa.llmTitle")}</span>
                <span
                  data-testid="path-ia-llm-status-badge"
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                    llmActive
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-surface-hover text-ink-muted"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      llmActive ? "bg-emerald-500" : "bg-ink-muted/60"
                    }`}
                  />
                  {llmActive
                    ? t("settings.pathIa.statusActive")
                    : t("settings.pathIa.statusInactive")}
                </span>
              </div>
              <p className="text-[11px] text-ink-muted">{t("settings.pathIa.llmDesc")}</p>
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={llmEnabled}
                onChange={(e) => setLlmEnabled(e.target.checked)}
                aria-label={t("settings.pathIa.llmEnabled")}
                data-testid="path-ia-llm-enabled"
                className="h-3.5 w-3.5 rounded border-default accent-accent"
              />
              <span>{t("settings.pathIa.llmEnabled")}</span>
            </label>
          </div>
          <div className={`space-y-2.5 transition-opacity ${llmEnabled ? "" : "opacity-60"}`}>
            <label className="block text-ink-secondary" htmlFor="path-ia-llm-url">
              {t("settings.pathIa.llmUrl")}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="path-ia-llm-url"
                uiSize="xs"
                value={llmUrl}
                onChange={(e) => setLlmUrl(e.target.value)}
                placeholder="http://ai:8080"
                className="flex-1"
                aria-label={t("settings.pathIa.llmUrl")}
                data-testid="path-ia-llm-url"
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => void handleProbe("llm")}
                disabled={llmProbe.probing || !llmUrl.trim()}
                data-testid="path-ia-llm-probe"
                className="shrink-0 whitespace-nowrap"
              >
                {llmProbe.probing ? t("settings.pathIa.probing") : t("settings.pathIa.probeModels")}
              </Button>
            </div>
            {llmProbe.probed && (
              <div className="pt-1">
                {llmProbe.error ? (
                  <p className="text-[11px] text-danger">{llmProbe.error}</p>
                ) : llmProbe.models.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">{t("settings.pathIa.noModels")}</p>
                ) : (
                  <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto pr-1">
                    {llmProbe.models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setLlmModel(m)}
                        data-testid="path-ia-llm-model-option"
                        className={`rounded border px-1.5 py-0.5 text-[11px] transition-colors ${
                          llmModel === m
                            ? "border-accent bg-accent/10 text-ink-primary font-medium"
                            : "border-subtle bg-surface-subtle text-ink-secondary hover:border-default"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* LLM Model + Timeout */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-ink-secondary">
                <span className="block">{t("settings.pathIa.llmModel")}</span>
                <Input
                  uiSize="xs"
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  placeholder="qwen3-4b"
                  className="w-full"
                  aria-label={t("settings.pathIa.llmModel")}
                  data-testid="path-ia-llm-model"
                />
              </label>
              <label className="space-y-1 text-ink-secondary">
                <span className="block">{t("settings.pathIa.timeoutSec")}</span>
                <Input
                  uiSize="xs"
                  type="number"
                  min={5}
                  max={600}
                  step={1}
                  value={timeoutSec}
                  onChange={(e) => setTimeoutSec(e.target.value)}
                  className="w-full"
                  aria-label={t("settings.pathIa.timeoutSec")}
                  data-testid="path-ia-timeout-sec"
                />
              </label>
            </div>
            {/* LLM API Key */}
            <label className="block space-y-1 text-ink-secondary">
              <span className="block">{t("settings.pathIa.llmApiKey")}</span>
              <div className="flex items-center gap-1.5">
                <Input
                  uiSize="xs"
                  type="password"
                  autoComplete="off"
                  value={llmApiKey}
                  onChange={(e) => {
                    setLlmApiKey(e.target.value);
                    if (e.target.value) setClearLlmApiKey(false);
                  }}
                  placeholder={
                    hasLlmApiKey && !clearLlmApiKey
                      ? t("settings.pathIa.apiKeyConfigured")
                      : t("settings.pathIa.apiKeyPlaceholder")
                  }
                  className="flex-1"
                  aria-label={t("settings.pathIa.llmApiKey")}
                  data-testid="path-ia-llm-api-key"
                />
                {hasLlmApiKey && !clearLlmApiKey && !llmApiKey && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setClearLlmApiKey(true)}
                    data-testid="path-ia-llm-api-key-clear"
                  >
                    {t("settings.pathIa.clearApiKey")}
                  </Button>
                )}
              </div>
            </label>
          </div>
        </div>
        </div>

        {/* Automatic tag review & diagnostics */}
        <div className="space-y-3 rounded-lg border border-subtle bg-surface-subtle/40 p-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-ink-primary">
              {t("settings.pathIa.automationTitle")}
            </div>
            <p className="text-[11px] text-ink-muted">{t("settings.pathIa.automationDesc")}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-ink-secondary">
              <label
                className={`inline-flex items-center gap-2 text-xs ${
                  envLocked.reviewIntervalMin ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={reviewEnabled}
                  disabled={Boolean(envLocked.reviewIntervalMin)}
                  onChange={(e) => setReviewEnabled(e.target.checked)}
                  aria-label={t("settings.pathIa.reviewEnabled")}
                  data-testid="path-ia-review-enabled"
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                <span>{t("settings.pathIa.reviewEnabled")}</span>
              </label>
              {envLocked.reviewIntervalMin && (
                <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-ink-muted">
                  {t("settings.lockedByEnv")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-ink-muted">{t("settings.pathIa.reviewIntervalMin")}</span>
              <Input
                uiSize="xs"
                type="number"
                min={1}
                max={10080}
                step={1}
                value={reviewIntervalMin}
                disabled={Boolean(envLocked.reviewIntervalMin) || !reviewEnabled}
                onChange={(e) => setReviewIntervalMin(e.target.value)}
                className="w-24"
                aria-label={t("settings.pathIa.reviewIntervalMin")}
                data-testid="path-ia-review-interval-min"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-subtle pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={inspectorEnabled}
                onChange={(e) => setInspectorEnabled(e.target.checked)}
                aria-label={t("settings.pathIa.inspectorEnabled")}
                data-testid="path-ia-inspector-enabled"
                className="h-3.5 w-3.5 accent-[var(--accent)]"
              />
              <span>{t("settings.pathIa.inspectorEnabled")}</span>
            </label>
            <label
              className={`inline-flex items-center gap-2 text-xs text-ink-secondary ${
                envLocked.debugLogsEnabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                checked={debugLogsEnabled}
                disabled={Boolean(envLocked.debugLogsEnabled)}
                onChange={(e) => setDebugLogsEnabled(e.target.checked)}
                aria-label={t("settings.pathIa.debugLogsEnabled")}
                data-testid="path-ia-debug-logs-enabled"
                className="h-3.5 w-3.5 accent-[var(--accent)]"
              />
              <span>{t("settings.pathIa.debugLogsEnabled")}</span>
              {envLocked.debugLogsEnabled && (
                <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-ink-muted">
                  {t("settings.lockedByEnv")}
                </span>
              )}
            </label>
          </div>

          <div className="space-y-2 border-t border-subtle pt-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setLogsOpen((prev) => !prev)}
                aria-expanded={logsOpen}
                data-testid="path-ia-recent-logs-toggle"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
              >
                {logsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{t("settings.pathIa.recentLogsToggle")}</span>
              </button>
              {logsOpen && recentThreeRuns.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => void handleCopyRecentLogs()}
                  data-testid="path-ia-recent-logs-copy"
                >
                  {logsCopied ? (
                    <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{logsCopied ? t("haze.ai.copied") : t("haze.ai.copyJson")}</span>
                </Button>
              )}
            </div>
            {logsOpen && (
              <div
                data-testid="path-ia-recent-logs-panel"
                className="rounded-md border border-subtle bg-surface-base/60 p-2"
              >
                <AutoTagRunsList recentRuns={recentThreeRuns} maxHeightClass="max-h-72" />
              </div>
            )}
          </div>
        </div>

        {/* Hugging Face (paired with LocalModelsManager below) */}
        <div className="space-y-2 rounded-lg border border-subtle bg-surface-subtle/40 p-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-ink-primary">
              {t("settings.pathIa.hfTitle")}
            </div>
            <p className="text-[11px] text-ink-muted">{t("settings.pathIa.hfDesc")}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1 text-ink-secondary">
              <span className="flex items-center gap-1.5">
                <span>{t("settings.pathIa.hfBaseUrl")}</span>
                {envLocked.hfBaseUrl && (
                  <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-ink-muted">
                    {t("settings.lockedByEnv")}
                  </span>
                )}
              </span>
              <Input
                uiSize="xs"
                value={hfBaseUrl}
                disabled={Boolean(envLocked.hfBaseUrl)}
                onChange={(e) => setHfBaseUrl(e.target.value)}
                placeholder="https://huggingface.co"
                className="w-full"
                aria-label={t("settings.pathIa.hfBaseUrl")}
                data-testid="path-ia-hf-base-url"
              />
            </label>
            <label className="space-y-1 text-ink-secondary">
              <span className="flex items-center gap-1.5">
                <span>{t("settings.pathIa.hfToken")}</span>
                {envLocked.hfToken && (
                  <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-ink-muted">
                    {t("settings.lockedByEnv")}
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1.5">
                <Input
                  uiSize="xs"
                  type="password"
                  autoComplete="off"
                  value={hfToken}
                  disabled={Boolean(envLocked.hfToken)}
                  onChange={(e) => {
                    setHfToken(e.target.value);
                    if (e.target.value) setClearHfToken(false);
                  }}
                  placeholder={
                    hasHfToken && !clearHfToken
                      ? t("settings.pathIa.apiKeyConfigured")
                      : t("settings.pathIa.hfTokenPlaceholder")
                  }
                  className="flex-1"
                  aria-label={t("settings.pathIa.hfToken")}
                  data-testid="path-ia-hf-token"
                />
                {!envLocked.hfToken && hasHfToken && !clearHfToken && !hfToken && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setClearHfToken(true)}
                    data-testid="path-ia-hf-token-clear"
                  >
                    {t("settings.pathIa.clearApiKey")}
                  </Button>
                )}
              </div>
            </label>
          </div>
        </div>

        <LocalModelsManager onAssignModel={handleAssignLocalModel} />
      </div>

      {footerContainer
        ? createPortal(
            <>
              <div className="min-w-0">
                {feedback && (
                  <p
                    role="status"
                    data-testid="path-ia-status"
                    className={`text-xs ${
                      feedback.type === "error" ? "text-danger" : "text-ink-secondary"
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={() => void handleReset()}
                  disabled={saving || resetting}
                  data-testid="path-ia-reset"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {resetting ? t("settings.pathIa.resetting") : t("settings.pathIa.reset")}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => void handleSave()}
                  disabled={saving || resetting}
                  data-testid="path-ia-save"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{saving ? t("settings.pathIa.saving") : t("settings.pathIa.save")}</span>
                </Button>
              </div>
            </>,
            footerContainer
          )
        : null}
    </div>
  );
}
