"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isEffectiveDark, useEditorFontSize, usePrefersDark } from "@/lib/theme";
import { I18nProvider } from "@/lib/i18n";
import CommandPalette from "@/components/CommandPalette";
import SettingsModal, { type SettingsSection } from "@/components/SettingsModal";
import { SubAppTransitionProvider } from "@/components/SubAppTransition";
import AppUpdateBanner from "@/components/AppUpdateBanner";
import { SUBAPP_SHORTCUTS } from "@/lib/subapp-shortcuts";

/**
 * Señal de tema como clase en <html> (theme.md R1–R2, R10–R12):
 * `html.dark` cuando el tema efectivo es oscuro; se actualiza sin recarga.
 */
function ThemeSync() {
  const dark = usePrefersDark();
  const [fontSize] = useEditorFontSize();
  const pathname = usePathname();
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--content-font-scale", String(fontSize / 16));
  }, [fontSize]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", isEffectiveDark());
    const directApp = pathname.startsWith("/ground")
      ? "ground"
      : pathname.startsWith("/summit")
        ? "summit"
        : pathname.startsWith("/haze")
          ? "haze"
          : null;
    if (directApp) {
      root.dataset.app = directApp;
    }
    const syncMeta = () => {
      const appAttr =
        directApp ??
        document.querySelector("main[data-app], div[data-app]")?.getAttribute("data-app");
      if (appAttr) root.dataset.app = appAttr;
      const topbarBg = getComputedStyle(root).getPropertyValue("--topbar-bg").trim();
      if (!topbarBg) return;
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((el) => el.setAttribute("content", topbarBg));
    };
    syncMeta();
    const raf = requestAnimationFrame(syncMeta);
    return () => cancelAnimationFrame(raf);
  }, [dark, pathname]);
  return null;
}

const TEXT_INPUT_SELECTOR = "input, textarea, select, [contenteditable]";

/**
 * Direct numeric shortcuts (`1`/`2`/`3`) to switch between sub-apps when no
 * text input/editor or modal dialog is active (navigation.md R14).
 */
function SubAppShortcuts() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;

      const target = SUBAPP_SHORTCUTS[e.key];
      if (!target) return;

      const eventTarget = e.target instanceof Element ? e.target : null;
      const activeEl = document.activeElement instanceof Element ? document.activeElement : null;
      if (
        eventTarget?.closest(TEXT_INPUT_SELECTOR) ||
        activeEl?.closest(TEXT_INPUT_SELECTOR)
      ) {
        return;
      }

      if (document.querySelector('[role="dialog"]')) return;
      if (pathname === target) return;

      e.preventDefault();
      router.push(target);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname, router]);

  return null;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true } },
      })
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("general");

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ section?: SettingsSection }>).detail;
      setSettingsSection(detail?.section ?? "general");
      setSettingsOpen(true);
    };
    const onOpenTags = () => {
      setSettingsSection("tags");
      setSettingsOpen(true);
    };
    window.addEventListener("path:open-settings", onOpen);
    window.addEventListener("path:open-tag-manager", onOpenTags);
    return () => {
      window.removeEventListener("path:open-settings", onOpen);
      window.removeEventListener("path:open-tag-manager", onOpenTags);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ThemeSync />
        <SubAppShortcuts />
        <SubAppTransitionProvider>
          {children}
          <CommandPalette />
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            initialSection={settingsSection}
          />
          <AppUpdateBanner />
        </SubAppTransitionProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
