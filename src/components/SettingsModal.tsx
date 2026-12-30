"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  Download,
  Kanban,
  Minus,
  Plus,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Tag as TagIcon,
  Upload,
  X,
} from "lucide-react";
import {
  CLIENT_VERSION,
  checkServerVersion,
  reloadWithAppUpdate,
  type VersionCheckResult,
} from "@/lib/appVersion";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { api } from "@/lib/api";
import { useI18n, type Locale } from "@/lib/i18n";
import {
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  useEditorFontSize,
  useThemePreference,
  type ThemePreference,
} from "@/lib/theme";
import { getStoredHomeApp, setStoredHomeApp, type HomeApp } from "@/lib/homeApp";
import {
  useSummitCardPrefs,
  type SummitCardDisplayPrefs,
} from "@/lib/summitPrefs";
import { useLinkPreviewMode, type LinkPreviewMode } from "@/lib/linkPreview";
import {
  getTagColorDef,
  TAG_COLOR_KEYS,
  TAG_LUMINANCE_MAX,
  TAG_LUMINANCE_MIN,
} from "@/lib/tagColors";
import { useTagLuminanceCap } from "@/lib/useTagLuminanceCap";
import { PathIaSettingsSection } from "@/components/PathIaSettingsSection";
import { TagManagerPanel } from "@/components/TagManagerModal";
import type { ImportSummary } from "@/lib/data-portability";

export type SettingsSection = "general" | "summit" | "ai" | "tags" | "data";

export function openSettingsModal(section: SettingsSection = "general") {
  window.dispatchEvent(
    new CustomEvent<{ section?: SettingsSection }>("path:open-settings", {
      detail: { section },
    })
  );
}

function sumCounts(counts: Record<string, number>): number {
  return Object.values(counts).reduce((acc, n) => acc + n, 0);
}

export default function SettingsModal({
  open,
  onClose,
  initialSection = "general",
}: {
  open: boolean;
  onClose: () => void;
  initialSection?: SettingsSection;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { locale, setLocale, t } = useI18n();
  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [tagSubModalOpen, setTagSubModalOpen] = useState(false);

  const { data: runtimeConfig } = useQuery({
    queryKey: ["auto-tag-config"],
    queryFn: () => api.getAutoTagConfig(),
    staleTime: 60_000,
    retry: false,
    enabled: open,
  });
  const [maxAttachmentMb, setMaxAttachmentMb] = useState("25");
  useEffect(() => {
    if (runtimeConfig?.maxAttachmentMb !== undefined) {
      setMaxAttachmentMb(String(runtimeConfig.maxAttachmentMb));
    }
  }, [runtimeConfig?.maxAttachmentMb]);

  const [themePref, setThemePref] = useThemePreference();
  const [editorFontSize, setEditorFontSize] = useEditorFontSize();
  const [summitCardPrefs, setSummitCardPrefs] = useSummitCardPrefs();
  const [tagLuminanceCap, setTagLuminanceCap] = useTagLuminanceCap();
  const [linkPreviewMode, setLinkPreviewMode] = useLinkPreviewMode();
  const [homeApp, setHomeApp] = useState<HomeApp>(() => getStoredHomeApp());
  const [checkingVersion, setCheckingVersion] = useState(false);
  const [versionState, setVersionState] = useState<VersionCheckResult | null>(null);
  const [reloadingApp, setReloadingApp] = useState(false);
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null);

  const runVersionCheck = useCallback(async () => {
    setCheckingVersion(true);
    setVersionState(null);
    const result = await checkServerVersion();
    setVersionState(result);
    setCheckingVersion(false);
  }, []);

  useEffect(() => {
    if (open) {
      setActiveSection(initialSection);
      setHomeApp(getStoredHomeApp());
      void runVersionCheck();
    } else {
      setTagSubModalOpen(false);
    }
  }, [open, initialSection, runVersionCheck]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );

  if (!open) return null;

  async function forceHardReload() {
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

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
        try {
          JSON.parse(text);
        } catch {
          throw new Error(t("settings.data.importError"));
        }
        res = await fetch("/api/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: text,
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

  const sections: {
    id: SettingsSection;
    label: string;
    icon: typeof SlidersHorizontal;
  }[] = [
    { id: "general", label: t("settings.section.general"), icon: SlidersHorizontal },
    { id: "summit", label: "Summit", icon: Kanban },
    { id: "ai", label: t("settings.section.ai"), icon: Sparkles },
    { id: "tags", label: t("settings.section.tags"), icon: TagIcon },
    { id: "data", label: t("settings.section.data"), icon: Database },
  ];

  return (
    <Dialog
      onClose={onClose}
      closeDisabled={tagSubModalOpen}
      ariaLabel={t("settings.title")}
      className="mx-4 flex h-[92dvh] w-[min(94vw,1200px)] flex-col overflow-hidden p-0"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-subtle px-5 py-3.5">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Path"
            width={48}
            height={48}
            className="h-10 w-10 shrink-0 object-contain"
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
                <span>{t("settings.version.checkError")}</span>
              ) : versionState?.status === "up-to-date" ? (
                <span>{t("settings.version.upToDate")}</span>
              ) : null}
              <button
                type="button"
                onClick={() => void runVersionCheck()}
                disabled={checkingVersion}
                title={t("settings.version.checkAction")}
                aria-label={t("settings.version.checkAction")}
                className="rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${checkingVersion ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>
        <Button variant="ghost" size="xs" onClick={onClose} aria-label={t("settings.close")}>
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {/* Body: Sidebar (desktop) / Top tabs (mobile) + Section content */}
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* Mobile tabs */}
        <nav
          aria-label={t("settings.title")}
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-subtle px-4 py-2 sm:hidden"
        >
          {sections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                data-testid={`settings-mobile-tab-${sec.id}`}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-surface-muted text-ink-primary"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop sidebar */}
        <nav
          aria-label={t("settings.title")}
          className="hidden w-44 shrink-0 flex-col gap-1 border-r border-subtle p-3 sm:flex"
        >
          {sections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                data-testid={`settings-tab-${sec.id}`}
                className={`flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-surface-muted font-medium text-ink-primary"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active section content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {activeSection === "summit" && (
            <div className="max-w-lg space-y-4" data-testid="settings-section-summit">
              <div className="space-y-3 rounded-lg border border-subtle bg-surface-subtle/40 p-4">
                <div>
                  <h3 className="text-sm font-medium text-ink-primary">
                    Información visible en las cards
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Elige qué metadatos se muestran en las tarjetas del tablero de Summit.
                  </p>
                </div>
                <div className="space-y-2.5 pt-1">
                  {(
                    [
                      { key: "tags", label: "Tags" },
                      { key: "priority", label: "Prioridad (borde lateral)" },
                      { key: "dueDate", label: "Fecha límite" },
                      { key: "comments", label: "Contador de comentarios" },
                      { key: "attachments", label: "Contador de adjuntos" },
                      { key: "sourceDoc", label: "Indicador de documento vinculado" },
                    ] as { key: keyof SummitCardDisplayPrefs; label: string }[]
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between gap-4 text-sm text-ink-secondary"
                    >
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={summitCardPrefs[item.key]}
                        onChange={(e) =>
                          setSummitCardPrefs({ [item.key]: e.target.checked })
                        }
                        className="h-4 w-4 rounded accent-blue-600"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === "general" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="settings-section-general">
              <div className="space-y-4 rounded-lg border border-subtle bg-surface-subtle/40 p-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-ink-primary">
                    {t("settings.general.appearanceTitle")}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {t("settings.general.appearanceDesc")}
                  </p>
                </div>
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
              </div>

              <div className="space-y-4 rounded-lg border border-subtle bg-surface-subtle/40 p-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-ink-primary">
                    {t("settings.general.behaviorTitle")}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {t("settings.general.behaviorDesc")}
                  </p>
                </div>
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
                  <span className="flex flex-col gap-0.5">
                    <span>{t("settings.maxAttachmentMb")}</span>
                    {runtimeConfig?.envLocked?.maxAttachmentMb && (
                      <span className="w-fit rounded bg-surface-hover px-1.5 py-0.5 text-[10px] text-ink-muted">
                        {t("settings.lockedByEnv")}
                      </span>
                    )}
                  </span>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    aria-label={t("settings.maxAttachmentMb")}
                    data-testid="settings-max-attachment-mb"
                    value={maxAttachmentMb}
                    disabled={Boolean(runtimeConfig?.envLocked?.maxAttachmentMb)}
                    onChange={(e) => setMaxAttachmentMb(e.target.value)}
                    onBlur={() => {
                      if (runtimeConfig?.envLocked?.maxAttachmentMb) return;
                      const n = Number(maxAttachmentMb);
                      if (!Number.isFinite(n)) return;
                      const clamped = Math.max(1, Math.min(500, Math.round(n)));
                      setMaxAttachmentMb(String(clamped));
                      void api
                        .updateAutoTagConfig({ maxAttachmentMb: clamped })
                        .then((next) => {
                          queryClient.setQueryData(["auto-tag-config"], next);
                        })
                        .catch(() => {});
                    }}
                    className="w-40"
                  />
                </label>

                {process.env.NODE_ENV === "development" && (
                  <div className="border-t border-subtle pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void forceHardReload()}
                      data-testid="settings-dev-reload"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t("app.devReload")}</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === "ai" && (
            <PathIaSettingsSection footerContainer={footerSlot} />
          )}

          {activeSection === "tags" && (
            <div className="space-y-5" data-testid="settings-section-tags">
              <div className="space-y-3 rounded-lg border border-subtle bg-surface-subtle/40 p-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-ink-primary">
                    {t("settings.tags.appearanceTitle")}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {t("settings.tags.appearanceDesc")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-ink-secondary">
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
                  <div className="flex w-44 items-center gap-2">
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
              </div>

              <TagManagerPanel
                active={open && activeSection === "tags"}
                embedded
                onSubModalChange={setTagSubModalOpen}
              />
            </div>
          )}

          {activeSection === "data" && (
            <div className="max-w-lg" data-testid="settings-section-data">
              <div className="space-y-4 rounded-lg border border-subtle bg-surface-subtle/40 p-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-medium text-ink-primary">
                    {t("settings.data.title")}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {t("settings.data.description")}
                  </p>
                </div>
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
                    className={`text-xs ${
                      statusMsg.type === "error" ? "text-danger" : "text-ink-secondary"
                    }`}
                  >
                    {statusMsg.text}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-subtle px-5 py-3">
        <div
          ref={setFooterSlot}
          className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2"
        />
        <Button variant="primary" size="md" onClick={onClose}>
          {t("settings.close")}
        </Button>
      </div>
    </Dialog>
  );
}
