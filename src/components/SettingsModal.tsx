"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Minus, Plus, RefreshCw, Upload, X } from "lucide-react";
import {
  CLIENT_VERSION,
  checkServerVersion,
  reloadWithAppUpdate,
  type VersionCheckResult,
} from "@/lib/appVersion";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { useI18n, type Locale } from "@/lib/i18n";
import {
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  useEditorFontSize,
  useThemePreference,
  type ThemePreference,
} from "@/lib/theme";
import { getStoredHomeApp, setStoredHomeApp, type HomeApp } from "@/lib/homeApp";
import { useLinkPreviewMode, type LinkPreviewMode } from "@/lib/linkPreview";
import {
  getTagColorDef,
  TAG_COLOR_KEYS,
  TAG_LUMINANCE_MAX,
  TAG_LUMINANCE_MIN,
} from "@/lib/tagColors";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";
import { useAutoTagGlow } from "@/lib/autoTagGlow";
import { api, type AutoTagConfig } from "@/lib/api";
import type { ImportSummary } from "@/lib/data-portability";

export function openSettingsModal() {
  window.dispatchEvent(new Event("path:open-settings"));
}

function sumCounts(counts: Record<string, number>): number {
  return Object.values(counts).reduce((acc, n) => acc + n, 0);
}

export default function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const [themePref, setThemePref] = useThemePreference();
  const [editorFontSize, setEditorFontSize] = useEditorFontSize();
  const [tagLuminanceCap, setTagLuminanceCap] = useTagLuminanceCap();
  const [linkPreviewMode, setLinkPreviewMode] = useLinkPreviewMode();
  const [autoTagGlow, setAutoTagGlow] = useAutoTagGlow();
  const [autoTagConfig, setAutoTagConfig] = useState<AutoTagConfig | null>(null);
  const [homeApp, setHomeApp] = useState<HomeApp>(() => getStoredHomeApp());
  const [checkingVersion, setCheckingVersion] = useState(false);
  const [versionState, setVersionState] = useState<VersionCheckResult | null>(null);
  const [reloadingApp, setReloadingApp] = useState(false);

  const runVersionCheck = useCallback(async () => {
    setCheckingVersion(true);
    setVersionState(null);
    const result = await checkServerVersion();
    setVersionState(result);
    setCheckingVersion(false);
  }, []);

  useEffect(() => {
    if (open) {
      setHomeApp(getStoredHomeApp());
      void runVersionCheck();
      api
        .getAutoTagConfig()
        .then(setAutoTagConfig)
        .catch(() => setAutoTagConfig(null));
    }
  }, [open, runVersionCheck]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );

  if (!open) return null;

  async function handleExport() {
    setExporting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/export", { cache: "no-store" });
      if (!res.ok) throw new Error(t("settings.data.exportError"));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const datePart = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `path-export-${datePart}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.data.exportError"),
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    setImporting(true);
    setStatusMsg(null);
    try {
      const isZip =
        file.name.toLowerCase().endsWith(".zip") || file.type.toLowerCase().includes("zip");

      let res: Response;
      if (isZip) {
        const buf = await file.arrayBuffer();
        res = await fetch("/api/import", {
          method: "POST",
          headers: { "Content-Type": "application/zip" },
          body: buf,
        });
      } else {
        const text = await file.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new Error(t("settings.data.importError"));
        }
        res = await fetch("/api/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        });
      }
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        summary?: ImportSummary;
      } | null;

      if (!res.ok || !body?.summary) {
        throw new Error(body?.error ?? t("settings.data.importError"));
      }

      const created = sumCounts(body.summary.created);
      const skipped = sumCounts(body.summary.skipped);
      setStatusMsg({
        type: "ok",
        text: t("settings.data.importSuccess")
          .replace("{created}", String(created))
          .replace("{skipped}", String(skipped)),
      });

      // La app no usa React Query para sus datos: la vista activa (p. ej. /
      // ground) escucha "path:data-imported" para recargar su estado.
      window.dispatchEvent(new Event("path:data-imported"));
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.data.importError"),
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <Dialog onClose={onClose} ariaLabel={t("settings.title")}>
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Path"
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              {t("settings.title")}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="tabular-nums font-medium" data-testid="settings-app-version">
                v{CLIENT_VERSION}
              </span>
              <span aria-hidden="true">·</span>
              {checkingVersion ? (
                <span>{t("settings.version.checking")}</span>
              ) : versionState?.status === "update-available" ? (
                <span className="inline-flex items-center gap-1.5 text-ink-primary">
                  <span className="tabular-nums">
                    {t("settings.version.updateAvailable").replace(
                      "{version}",
                      versionState.serverVersion
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReloadingApp(true);
                      void reloadWithAppUpdate();
                    }}
                    disabled={reloadingApp}
                    className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium text-ink-inverse transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {t("app.updateAction")}
                  </button>
                </span>
              ) : versionState?.status === "error" ? (
                <span className="text-danger">{t("settings.version.checkError")}</span>
              ) : versionState?.status === "up-to-date" ? (
                <span>{t("settings.version.upToDate")}</span>
              ) : null}
              <button
                type="button"
                onClick={() => void runVersionCheck()}
                disabled={checkingVersion || reloadingApp}
                aria-label={t("settings.version.checkAction")}
                title={t("settings.version.checkAction")}
                className="inline-flex items-center rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${checkingVersion ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("settings.close")}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-4">
        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.language")}</span>
          <Select
            aria-label={t("settings.language")}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="w-40"
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </Select>
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.theme")}</span>
          <Select
            aria-label={t("settings.theme")}
            value={themePref}
            onChange={(e) => setThemePref(e.target.value as ThemePreference)}
            className="w-40"
          >
            <option value="system">{t("settings.theme.system")}</option>
            <option value="light">{t("settings.theme.light")}</option>
            <option value="dark">{t("settings.theme.dark")}</option>
          </Select>
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.homeApp")}</span>
          <Select
            aria-label={t("settings.homeApp")}
            value={homeApp}
            onChange={(e) => {
              const next = e.target.value as HomeApp;
              setHomeApp(next);
              setStoredHomeApp(next);
              router.refresh();
            }}
            className="w-40"
          >
            <option value="haze">Haze</option>
            <option value="ground">Ground</option>
            <option value="summit">Summit</option>
          </Select>
        </label>

        <div className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.fontSize")}</span>
          <div className="flex w-40 items-center justify-between rounded-md border border-default bg-surface px-1 py-0.5">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setEditorFontSize(editorFontSize - 1)}
              disabled={editorFontSize <= EDITOR_FONT_SIZE_MIN}
              aria-label={t("settings.fontSize.decrease")}
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <span className="tabular-nums text-xs font-medium text-ink-primary">
              {editorFontSize}px
            </span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setEditorFontSize(editorFontSize + 1)}
              disabled={editorFontSize >= EDITOR_FONT_SIZE_MAX}
              aria-label={t("settings.fontSize.increase")}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <div className="flex flex-col gap-1">
            <span>{t("settings.tagLuminance")}</span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {TAG_COLOR_KEYS.map((key) => {
                const hex = getTagColorDef(key, tagLuminanceCap)?.hex;
                return (
                  <span
                    key={key}
                    className="h-2.5 w-2.5 rounded-full"
                    style={hex ? { backgroundColor: hex } : undefined}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex w-40 items-center gap-2">
            <input
              type="range"
              aria-label={t("settings.tagLuminance")}
              min={TAG_LUMINANCE_MIN}
              max={TAG_LUMINANCE_MAX}
              step={5}
              value={tagLuminanceCap}
              onChange={(e) => setTagLuminanceCap(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-accent"
            />
            <span className="w-9 text-right tabular-nums text-xs font-medium text-ink-primary">
              {tagLuminanceCap}%
            </span>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.linkPreviews")}</span>
          <Select
            aria-label={t("settings.linkPreviews")}
            value={linkPreviewMode}
            onChange={(e) => setLinkPreviewMode(e.target.value as LinkPreviewMode)}
            className="w-40"
          >
            <option value="off">{t("settings.linkPreviews.off")}</option>
            <option value="compact">{t("settings.linkPreviews.compact")}</option>
            <option value="rich">{t("settings.linkPreviews.rich")}</option>
          </Select>
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.autoTagGlow")}</span>
          <input
            type="checkbox"
            role="switch"
            aria-label={t("settings.autoTagGlow")}
            checked={autoTagGlow}
            onChange={(e) => setAutoTagGlow(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-accent"
          />
        </label>

        {autoTagConfig && (autoTagConfig.jevConfigured || autoTagConfig.llmConfigured) && (
          <div className="space-y-2 border-t border-subtle pt-3">
            <div className="text-xs font-medium text-ink-primary">
              {t("settings.autoTag.title")}
            </div>
            {autoTagConfig.jevConfigured && (
              <label className="flex items-center justify-between gap-4 text-xs text-ink-secondary">
                <span>{t("settings.autoTag.jevModel")}</span>
                {autoTagConfig.availableJevModels && autoTagConfig.availableJevModels.length > 0 ? (
                  <Select
                    aria-label={t("settings.autoTag.jevModel")}
                    value={autoTagConfig.jevModel}
                    onChange={(e) => {
                      const jevModel = e.target.value;
                      setAutoTagConfig((prev) => (prev ? { ...prev, jevModel } : prev));
                      void api.updateAutoTagConfig({ jevModel });
                    }}
                    className="w-48 text-xs"
                  >
                    <option value="">{t("settings.autoTag.default")}</option>
                    {autoTagConfig.availableJevModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="truncate font-mono text-[11px] text-ink-muted">
                    {autoTagConfig.jevModel || t("settings.autoTag.default")}
                  </span>
                )}
              </label>
            )}
            {autoTagConfig.llmConfigured && (
              <label className="flex items-center justify-between gap-4 text-xs text-ink-secondary">
                <span>{t("settings.autoTag.llmModel")}</span>
                {autoTagConfig.availableLlmModels && autoTagConfig.availableLlmModels.length > 0 ? (
                  <Select
                    aria-label={t("settings.autoTag.llmModel")}
                    value={autoTagConfig.llmModel}
                    onChange={(e) => {
                      const llmModel = e.target.value;
                      setAutoTagConfig((prev) => (prev ? { ...prev, llmModel } : prev));
                      void api.updateAutoTagConfig({ llmModel });
                    }}
                    className="w-48 text-xs"
                  >
                    <option value="">{t("settings.autoTag.default")}</option>
                    {autoTagConfig.availableLlmModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="truncate font-mono text-[11px] text-ink-muted">
                    {autoTagConfig.llmModel || t("settings.autoTag.default")}
                  </span>
                )}
              </label>
            )}
          </div>
        )}

        <div className="border-t border-subtle pt-4">
          <div className="mb-1 text-sm font-medium text-ink-primary">
            {t("settings.data.title")}
          </div>
          <p className="mb-3 text-xs text-ink-muted">
            {t("settings.data.description")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExport}
              disabled={exporting || importing}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {exporting ? t("settings.data.exporting") : t("settings.data.export")}
              </span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={exporting || importing}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {importing ? t("settings.data.importing") : t("settings.data.import")}
              </span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.json,application/zip,application/json"
              className="hidden"
              data-testid="settings-import-input"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
            />
          </div>
          {statusMsg && (
            <p
              role="status"
              className={`mt-2 text-xs ${
                statusMsg.type === "error" ? "text-danger" : "text-ink-secondary"
              }`}
            >
              {statusMsg.text}
            </p>
          )}
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <Button variant="primary" size="md" onClick={onClose}>
          {t("settings.close")}
        </Button>
      </div>
    </Dialog>
  );
}
