"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

const SUB_APP_ORDER = ["/haze", "/ground", "/summit"] as const;
export type SubAppKey = "haze" | "ground" | "summit";

const KEY_TO_INDEX: Record<SubAppKey, number> = {
  haze: 0,
  ground: 1,
  summit: 2,
};

const SWIPE_MIN_DISTANCE_PX = 48;
const SWIPE_HORIZONTAL_RATIO = 1.5;

/**
 * Horizontal touch swipe on the topbar to switch between sub-apps
 * in `Haze ↔ Ground ↔ Summit` order, stopping at the ends.
 */
export function useTopbarSwipe(current: SubAppKey) {
  const router = useRouter();
  const startRef = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        startRef.current = null;
        return;
      }
      startRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = startRef.current;
      startRef.current = null;
      if (!start || e.changedTouches.length === 0) return;

      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;

      if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX) return;
      if (Math.abs(dx) <= Math.abs(dy) * SWIPE_HORIZONTAL_RATIO) return;

      const idx = KEY_TO_INDEX[current];
      if (dx < 0 && idx < SUB_APP_ORDER.length - 1) {
        router.push(SUB_APP_ORDER[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        router.push(SUB_APP_ORDER[idx - 1]);
      }
    },
    onTouchCancel: () => {
      startRef.current = null;
    },
  };
}
