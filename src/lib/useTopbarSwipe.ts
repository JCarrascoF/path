"use client";

import { useEffect, useRef, type RefObject } from "react";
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

const COMMIT_RATIO = 0.26;
// Offset mínimo de salida al commit: el main nunca recorre más de medio
// viewport, sin importar cuánto más haya avanzado el dedo (mobile-usability.md R9).
const EXIT_OFFSET_RATIO = 0.5;
const DEADZONE_PX = 12;
const EDGE_GUARD_PX = 24;
const START_ANGLE_RATIO = 1.4;
const COMMIT_ANGLE_RATIO = 1.2;
const BOUNCE_MS = 360;

function getTarget(current: SubAppKey, dir: "next" | "prev"): SubAppKey | null {
  const idx = KEY_TO_INDEX[current];
  const nextIdx = dir === "next" ? idx + 1 : idx - 1;
  return nextIdx >= 0 && nextIdx < SUB_APP_ORDER.length
    ? SUB_APP_ORDER[nextIdx]
    : null;
}

/**
 * Horizontal touch swipe on the topbar to switch between sub-apps
 * in `Haze ↔ Ground ↔ Summit` order, stopping at the ends.
 * Tracks the active view with the finger, applies rubber-band at edges,
 * bounces back if cancelled, and hands off seamlessly on commit.
 */
export function useTopbarSwipe(
  current: SubAppKey,
  viewportRef?: RefObject<HTMLElement | null>
) {
  const router = useRouter();
  const { startTransition, setSwipePreview, cancelSwipePreview } =
    useSubAppTransition();
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    dragOriginX: number;
    eligible: boolean;
    dragging: boolean;
    mainEl: HTMLElement | null;
    prefetchedDir: "next" | "prev" | null;
    lastDir: "next" | "prev";
  }>({
    startX: 0,
    startY: 0,
    dragOriginX: 0,
    eligible: false,
    dragging: false,
    mainEl: null,
    prefetchedDir: null,
    lastDir: "next",
  });
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearBounceTimer = () => {
    if (bounceTimerRef.current) {
      clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearBounceTimer();
  }, []);

  const resetMain = (animateBack: boolean, dir: "next" | "prev" = "next") => {
    const g = gestureRef.current;
    const el = g.mainEl;
    g.mainEl = null;
    if (!el) return;

    if (animateBack) {
      el.style.transition =
        "transform 0.36s var(--motion-nav-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.36s ease-out, border-radius 0.36s ease-out";
      el.style.transform = "";
      el.style.opacity = "";
      el.style.borderRadius = "";
      cancelSwipePreview(dir);
      clearBounceTimer();
      bounceTimerRef.current = setTimeout(() => {
        el.style.transition = "";
        el.style.overflow = "";
        el.style.willChange = "";
        bounceTimerRef.current = null;
      }, BOUNCE_MS);
    } else {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
      el.style.borderRadius = "";
      el.style.overflow = "";
      el.style.willChange = "";
      setSwipePreview(null);
    }
  };

  return {
    onTouchStart: (e: React.TouchEvent) => {
      clearBounceTimer();
      const g = gestureRef.current;
      if (g.dragging) {
        resetMain(false);
      }
      g.dragging = false;
      g.eligible = false;
      g.prefetchedDir = null;

      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const vw = window.innerWidth || 375;
      if (t.clientX < EDGE_GUARD_PX || t.clientX > vw - EDGE_GUARD_PX) return;

      g.startX = t.clientX;
      g.startY = t.clientY;
      g.dragOriginX = t.clientX;
      g.lastDir = "next";
      g.eligible = true;
    },
    onTouchMove: (e: React.TouchEvent) => {
      const g = gestureRef.current;
      if (!g.eligible || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;

      if (!g.dragging) {
        if (Math.abs(dy) > 16 && Math.abs(dy) >= Math.abs(dx)) {
          g.eligible = false;
          return;
        }
        if (
          Math.abs(dx) < DEADZONE_PX ||
          Math.abs(dx) <= Math.abs(dy) * START_ANGLE_RATIO
        ) {
          return;
        }
        const mainEl = viewportRef?.current;
        if (!mainEl) {
          g.eligible = false;
          return;
        }
        g.mainEl = mainEl;
        g.dragOriginX = t.clientX;
        g.dragging = true;
      }

      const visualDeltaX = t.clientX - g.dragOriginX;
      const dir: "next" | "prev" = dx < 0 ? "next" : "prev";
      g.lastDir = dir;
      const target = getTarget(current, dir);
      const vw = window.innerWidth || 375;
      const el = g.mainEl;

      if (el) {
        el.style.transition = "none";
        el.style.willChange = "transform, opacity";
        el.style.borderRadius = "16px";
        el.style.overflow = "hidden";
        if (target) {
          const progress = Math.min(1, Math.abs(visualDeltaX) / (vw * 0.85));
          el.style.transform = `translate3d(${visualDeltaX}px, 0, 0)`;
          el.style.opacity = String(
            Math.max(0.18, 1 - progress * 0.82).toFixed(3)
          );
        } else {
          el.style.transform = `translate3d(${visualDeltaX * 0.25}px, 0, 0)`;
          el.style.opacity = "";
        }
      }

      if (target) {
        if (g.prefetchedDir !== dir) {
          g.prefetchedDir = dir;
          router.prefetch(`/${target}`);
        }
        const commitThreshold = vw * COMMIT_RATIO;
        setSwipePreview({
          target,
          dir,
          progress: Math.min(1, Math.abs(visualDeltaX) / commitThreshold),
          offsetX: visualDeltaX + (dir === "next" ? vw : -vw),
          opacity: 1,
        });
      } else {
        setSwipePreview(null);
      }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const g = gestureRef.current;
      const wasDragging = g.dragging;
      g.dragging = false;
      if (!g.eligible || e.changedTouches.length === 0) {
        if (wasDragging) resetMain(true, g.lastDir);
        return;
      }
      g.eligible = false;

      const t = e.changedTouches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      const dir: "next" | "prev" = dx < 0 ? "next" : "prev";
      const target = getTarget(current, dir);
      const vw = window.innerWidth || 375;

      const isValidSwipe =
        Math.abs(dx) >= vw * COMMIT_RATIO &&
        Math.abs(dx) > Math.abs(dy) * COMMIT_ANGLE_RATIO;

      if (!isValidSwipe || !target) {
        if (wasDragging) resetMain(true, dir);
        return;
      }

      const visualDeltaX = t.clientX - g.dragOriginX;
      const commitState = {
        dir,
        offset: visualDeltaX + (dir === "next" ? vw : -vw),
        opacity: 1,
      };

      const el = g.mainEl;
      g.mainEl = null;
      if (el) {
        const exitX =
          dir === "next"
            ? Math.min(visualDeltaX, -vw * EXIT_OFFSET_RATIO)
            : Math.max(visualDeltaX, vw * EXIT_OFFSET_RATIO);
        el.style.transition =
          "transform 0.38s var(--motion-nav-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.34s ease-out";
        el.style.transform = `translate3d(${exitX}px, 0, 0)`;
        el.style.opacity = "0";
      }

      startTransition(target, commitState);
      router.push(`/${target}`);
    },
    onTouchCancel: () => {
      const g = gestureRef.current;
      const wasDragging = g.dragging;
      g.eligible = false;
      g.dragging = false;
      if (wasDragging) resetMain(true, g.lastDir);
    },
  };
}
