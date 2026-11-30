"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import pkg from "../../package.json";
import { useI18n } from "@/lib/i18n";

const CLIENT_VERSION = pkg.version;
const CHECK_COOLDOWN_MS = 60_000;

/**
 * Polls `/api/health` when the app regains visibility or focus (with a 60s
 * cooldown) and displays a non-blocking update banner if the server version
 * differs from the running client bundle.
 */
export default function AppUpdateBanner() {
  const { t } = useI18n();
  const [serverVersion, setServerVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [reloading, setReloading] = useState(false);
  const lastCheckRef = useRef(0);

  const checkVersion = useCallback(async () => {
    if (dismissed || document.visibilityState === "hidden") return;
    const now = Date.now();
    if (now - lastCheckRef.current < CHECK_COOLDOWN_MS) return;
    lastCheckRef.current = now;

    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: unknown };
      if (typeof data.version === "string" && data.version !== CLIENT_VERSION) {
        setServerVersion(data.version);
      }
    } catch {
      /* ignore transient network errors */
    }
  }, [dismissed]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };
    const onFocus = () => {
      void checkVersion();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [checkVersion]);

  const handleReload = async () => {
    setReloading(true);
    try {
      if ("caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch {
      /* ignore cache/SW errors and proceed with reload */
    }
    window.location.reload();
  };

  if (!serverVersion || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="app-update-banner"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-lg border border-[var(--border-default)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] shadow-lg sm:inset-x-auto sm:right-4"
    >
      <span className="truncate font-medium">{t("app.updateAvailable")}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleReload()}
          disabled={reloading}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--text-inverse)] transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${reloading ? "animate-spin" : ""}`} />
          <span>{t("app.updateAction")}</span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t("app.updateDismiss")}
          className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
