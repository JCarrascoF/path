"use client";

import AppSwitcher from "@/components/AppSwitcher";
import NewHazeButton from "../NewHazeButton";
import { OverviewView, useHazesCount } from "./OverviewView";

/**
 * Haze Overview — página: header (AppSwitcher + counter) + cuerpo `OverviewView`.
 * (haze-view.md §5, §6; haze-capture-overlay.md I5: `OverviewView` es el cuerpo reutilizable.)
 */
export default function HazeOverview() {
  const hazesCount = useHazesCount();
  return (
    <main className="flex h-screen flex-col overflow-hidden bg-neutral-50 dark:bg-neutral-950">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
        <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
        <div className="flex items-center gap-3">
          <span className="text-xs text-neutral-500">{hazesCount} hazes</span>
          <NewHazeButton />
        </div>
      </header>
      <OverviewView />
    </main>
  );
}
