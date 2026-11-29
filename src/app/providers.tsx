"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isEffectiveDark, usePrefersDark } from "@/lib/theme";
import { I18nProvider } from "@/lib/i18n";
import CommandPalette from "@/components/CommandPalette";
import SettingsModal from "@/components/SettingsModal";
import { SubAppTransitionProvider } from "@/components/SubAppTransition";

/**
 * Señal de tema como clase en <html> (theme.md R1–R2, R10–R12):
 * `html.dark` cuando el tema efectivo es oscuro; se actualiza sin recarga.
 */
function ThemeSync() {
  const dark = usePrefersDark();
  const pathname = usePathname();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isEffectiveDark());
    const raf = requestAnimationFrame(() => {
      const appEl = document.querySelector("[data-app]") ?? document.documentElement;
      const topbarBg = getComputedStyle(appEl).getPropertyValue("--topbar-bg").trim();
      if (!topbarBg) return;
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((el) => el.setAttribute("content", topbarBg));
    });
    return () => cancelAnimationFrame(raf);
  }, [dark, pathname]);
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

  useEffect(() => {
    const onOpen = () => setSettingsOpen(true);
    window.addEventListener("path:open-settings", onOpen);
    return () => window.removeEventListener("path:open-settings", onOpen);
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
        <SubAppTransitionProvider>
          {children}
          <CommandPalette />
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
          />
        </SubAppTransitionProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
