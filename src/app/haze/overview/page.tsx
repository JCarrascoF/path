"use client";

import AppSwitcher from "@/components/AppSwitcher";
import NewHazeButton from "../NewHazeButton";
import { useHazesCount } from "./OverviewView";

/**
 * Haze Overview — página: solo el header; el cuerpo `OverviewView` vive en
 * `src/app/haze/layout.tsx` para no remontarse entre rutas
 * (overview.md §1–§3; capture.md §6 I4).
 */
export default function HazeOverview() {
  const hazesCount = useHazesCount();
  return (
    <header className="relative z-10 flex h-14 items-center justify-between border-b border-neutral-200 bg-white px-4 dark:border-neutral-800 dark:bg-neutral-900">
      <AppSwitcher current={{ label: "Haze", path: "/haze" }} />
      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-500">{hazesCount} hazes</span>
        <NewHazeButton />
      </div>
    </header>
  );
}
