"use client";

import { useRef } from "react";
import AppSwitcher from "@/components/AppSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import NewHazeButton from "../NewHazeButton";
import { useHazesCount } from "./OverviewView";
import { useTopbarSwipe } from "@/lib/useTopbarSwipe";

/**
 * Haze Overview — página: solo el header; el cuerpo `OverviewView` vive en
 * `src/app/haze/layout.tsx` para no remontarse entre rutas
 * (overview.md §1–§3; capture.md §6 I4).
 */
export default function HazeOverview() {
  const hazesCount = useHazesCount();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const topbarSwipe = useTopbarSwipe("haze", viewportRef);
  return (
    <>
      <header
        {...topbarSwipe}
        className="topbar-safe fixed inset-x-0 top-0 z-10 flex items-center justify-between gap-2 border-b border-subtle bg-topbar px-3 md:px-4"
      >
        <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-muted">{hazesCount} hazes</span>
          <NewHazeButton />
          <ThemeToggle />
        </div>
      </header>
      <div
        ref={viewportRef}
        data-testid="haze-overview-viewport"
        className="pointer-events-none relative h-full"
      />
    </>
  );
}
