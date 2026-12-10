"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import AppSwitcher from "@/components/AppSwitcher";
import { CommandPaletteButton } from "@/components/CommandPalette";
import { TagManagerButton } from "@/components/TagManagerModal";
import NewHazeButton from "./NewHazeButton";
import { useHazesCount } from "./overview/OverviewView";
import { useTopbarSwipe } from "@/lib/useTopbarSwipe";
import { useI18n } from "@/lib/i18n";
import { FOCUS_RING } from "@/components/ui/Button";

/**
 * Haze Overview (`/haze`) — página principal de Haze: solo el header; el
 * cuerpo `OverviewView` vive en `src/app/haze/layout.tsx` para no remontarse
 * entre rutas (overview.md §1–§3; capture.md §6 I4).
 *
 * Swipe viewport (mobile-usability.md R9): la raíz del layout persistente,
 * que contiene `OverviewView` y el cuerpo de esta ruta.
 */
export default function HazeOverview() {
  const router = useRouter();
  const { t } = useI18n();
  const hazesCount = useHazesCount();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const topbarSwipe = useTopbarSwipe("haze", viewportRef);

  useEffect(() => {
    viewportRef.current = document.querySelector(
      "[data-testid='haze-layout-root']"
    );
  });

  return (
    <>
      <header
        {...topbarSwipe}
        className="topbar-safe fixed inset-x-0 top-0 z-10 flex items-center justify-between gap-2 border-b border-subtle bg-topbar px-3 md:px-4"
      >
        <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        <div className="flex items-center gap-2 md:gap-3">
          <span className="text-xs text-ink-muted">{hazesCount} hazes</span>
          <TagManagerButton />
          <CommandPaletteButton />
          <span className="hidden md:inline-flex">
            <NewHazeButton />
          </span>
        </div>
      </header>
      <button
        type="button"
        onClick={() => router.push("/haze/capture")}
        aria-label={t("haze.newFab")}
        data-testid="haze-overview-fab"
        className={`md:hidden fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 flex h-12 w-12 items-center justify-center rounded-full bg-surface-inverse text-text-inverse shadow-lg transition-transform active:scale-95 ${FOCUS_RING}`}
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
      </button>
    </>
  );
}
