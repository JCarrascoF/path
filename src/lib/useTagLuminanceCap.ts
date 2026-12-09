"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  TAG_LUMINANCE_DEFAULT,
  TAG_LUMINANCE_MAX,
  TAG_LUMINANCE_MIN,
  TAG_LUMINANCE_STORAGE_KEY,
} from "./tagColors";

let lumListeners: (() => void)[] = [];
let cachedLuminanceCap: number | null = null;

function clampLuminanceCap(n: number): number {
  return Math.min(TAG_LUMINANCE_MAX, Math.max(TAG_LUMINANCE_MIN, Math.round(n)));
}

function readStoredLuminanceCap(): number {
  if (typeof window === "undefined") return TAG_LUMINANCE_DEFAULT;
  try {
    const v = localStorage.getItem(TAG_LUMINANCE_STORAGE_KEY);
    if (v !== null) {
      const parsed = Number(v);
      if (Number.isFinite(parsed)) return clampLuminanceCap(parsed);
    }
  } catch {
    /* noop */
  }
  return TAG_LUMINANCE_DEFAULT;
}

function getLuminanceSnapshot(): number {
  if (cachedLuminanceCap === null && typeof window !== "undefined") {
    cachedLuminanceCap = readStoredLuminanceCap();
  }
  return cachedLuminanceCap ?? TAG_LUMINANCE_DEFAULT;
}

function getLuminanceServerSnapshot(): number {
  return TAG_LUMINANCE_DEFAULT;
}

function subscribeLuminance(listener: () => void) {
  lumListeners.push(listener);
  return () => {
    lumListeners = lumListeners.filter((l) => l !== listener);
  };
}

export function setTagLuminanceCap(next: number) {
  const clamped = clampLuminanceCap(next);
  cachedLuminanceCap = clamped;
  try {
    localStorage.setItem(TAG_LUMINANCE_STORAGE_KEY, String(clamped));
  } catch {
    /* noop */
  }
  lumListeners.forEach((l) => l());
}

export function useTagLuminanceCap(): [number, (next: number) => void] {
  const cap = useSyncExternalStore(
    subscribeLuminance,
    getLuminanceSnapshot,
    getLuminanceServerSnapshot
  );
  const setCap = useCallback((next: number) => setTagLuminanceCap(next), []);
  return [cap, setCap];
}
