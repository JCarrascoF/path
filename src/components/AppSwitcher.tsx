"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, RotateCw, Settings, Tag } from "lucide-react";
import { Popover } from "./ui/Popover";
import { FOCUS_RING } from "./ui/Button";
import { useI18n } from "@/lib/i18n";
import { openSettingsModal } from "./SettingsModal";
import { openTagManagerModal } from "./TagManagerModal";

/**
 * AppSwitcher — menú desplegable de navegación entre sub-apps.
 * Es el único mecanismo UI de navegación entre sub-apps (R3–R5, I2 de
 * `docs/product/spec/navigation.md`). El texto del botón no cambia entre
 * vistas dentro de una misma sub-app.
 */
type AppSwitcherProps = {
  current: { label: string; path: string };
};

const SUB_APPS: { label: string; path: string }[] = [
  { label: "Haze", path: "/haze" },
  { label: "Ground", path: "/ground" },
  { label: "Summit", path: "/summit" },
];

export default function AppSwitcher({ current }: AppSwitcherProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // R5: click fuera cierra el menú sin navegar.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const select = (app: { label: string; path: string }) => {
    setOpen(false);
    if (app.path === current.path) return; // R5: item actual → cierra sin navegar
    router.push(app.path);
  };

  const forceHardReload = async () => {
    setOpen(false);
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
  };

  return (
    <div ref={rootRef} className="relative flex items-center">
      <button
        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-hover ${FOCUS_RING}`}
        aria-label={t("app.switch")}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt=""
          width={28}
          height={28}
          className="h-7 w-7 shrink-0 object-contain"
        />
        <span>{current.label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
      </button>
      {open && (
        <Popover
          role="menu"
          aria-label={t("app.subapps")}
          className="absolute left-0 top-full z-50 mt-1.5 w-40 p-1"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false); // R5: Esc cierra sin navegar
          }}
        >
          {SUB_APPS.map((app) => (
            <button
              key={app.path}
              role="menuitem"
              className={`block w-full rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${FOCUS_RING} ${
                app.path === current.path
                  ? "bg-accent-soft font-semibold text-accent-ink"
                  : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
              }`}
              onClick={() => select(app)}
            >
              {app.label}
            </button>
          ))}
          <div className="my-1 border-t border-subtle" role="separator" />
          <button
            role="menuitem"
            data-testid="app-switcher-tags"
            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
            onClick={() => {
              setOpen(false);
              openTagManagerModal();
            }}
          >
            <Tag className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>{t("tags.manageTitle")}</span>
          </button>
          <button
            role="menuitem"
            className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
            onClick={() => {
              setOpen(false);
              openSettingsModal();
            }}
          >
            <Settings className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>{t("app.settings")}</span>
          </button>
          {process.env.NODE_ENV === "development" && (
            <button
              role="menuitem"
              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary ${FOCUS_RING}`}
              onClick={() => void forceHardReload()}
            >
              <RotateCw className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>{t("app.devReload")}</span>
            </button>
          )}
        </Popover>
      )}
    </div>
  );
}
