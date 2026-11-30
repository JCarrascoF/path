"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import {
  useSubAppTransition,
  type SubAppKey,
} from "@/components/SubAppTransition";

export type { SubAppKey };

const SUB_APP_ORDER: SubAppKey[] = ["haze", "ground", "summit"];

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
 * Provides live topbar color preview on drag and a destination skeleton on release.
 */
export function useTopbarSwipe(current: SubAppKey) {
  const router = useRouter();
  const { startTransition, setSwipePreview } = useSubAppTransition();
  const startRef = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        startRef.current = null;
        setSwipePreview(null);
        return;
      }
      startRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    },
    onTouchMove: (e: React.TouchEvent) => {
      const start = startRef.current;
      if (!start || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (Math.abs(dx) < 12 || Math.abs(dx) <= Math.abs(dy)) {
        setSwipePreview(null);
        return;
      }
      const idx = KEY_TO_INDEX[current];
      const targetIdx = dx < 0 ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= SUB_APP_ORDER.length) {
        setSwipePreview(null);
        return;
      }
      setSwipePreview({
        target: SUB_APP_ORDER[targetIdx],
        progress: Math.min(1, Math.abs(dx) / SWIPE_MIN_DISTANCE_PX),
      });
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = startRef.current;
      startRef.current = null;
      setSwipePreview(null);
      if (!start || e.changedTouches.length === 0) return;

      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;

      if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX) return;
      if (Math.abs(dx) <= Math.abs(dy) * SWIPE_HORIZONTAL_RATIO) return;

      const idx = KEY_TO_INDEX[current];
      if (dx < 0 && idx < SUB_APP_ORDER.length - 1) {
        const target = SUB_APP_ORDER[idx + 1];
        startTransition(target);
        router.push(`/${target}`);
      } else if (dx > 0 && idx > 0) {
        const target = SUB_APP_ORDER[idx - 1];
        startTransition(target);
        router.push(`/${target}`);
      }
    },
    onTouchCancel: () => {
      startRef.current = null;
      setSwipePreview(null);
    },
  };
}
