"use client";

import { useCallback, useSyncExternalStore } from "react";

export const AUTO_TAG_GLOW_STORAGE_KEY = "path.autoTagGlow";
export const AUTO_TAG_GLOW_DEFAULT = true;

let glowListeners: (() => void)[] = [];
let cachedGlow: boolean | null = null;

function readStoredAutoTagGlow(): boolean {
  if (typeof window === "undefined") return AUTO_TAG_GLOW_DEFAULT;
  try {
    const v = localStorage.getItem(AUTO_TAG_GLOW_STORAGE_KEY);
    if (v === "false" || v === "0") return false;
    if (v === "true" || v === "1") return true;
  } catch {
    /* noop */
  }
  return AUTO_TAG_GLOW_DEFAULT;
}

function getGlowSnapshot(): boolean {
  if (cachedGlow === null && typeof window !== "undefined") {
    cachedGlow = readStoredAutoTagGlow();
  }
  return cachedGlow ?? AUTO_TAG_GLOW_DEFAULT;
}

function getGlowServerSnapshot(): boolean {
  return AUTO_TAG_GLOW_DEFAULT;
}

function subscribeGlow(listener: () => void) {
  glowListeners.push(listener);
  return () => {
    glowListeners = glowListeners.filter((l) => l !== listener);
  };
}

export function setAutoTagGlow(next: boolean): void {
  cachedGlow = next;
  try {
    localStorage.setItem(AUTO_TAG_GLOW_STORAGE_KEY, String(next));
  } catch {
    /* noop */
  }
  glowListeners.forEach((l) => l());
}

export function useAutoTagGlow(): [boolean, (next: boolean) => void] {
  const glow = useSyncExternalStore(
    subscribeGlow,
    getGlowSnapshot,
    getGlowServerSnapshot
  );
  const setGlow = useCallback((next: boolean) => setAutoTagGlow(next), []);
  return [glow, setGlow];
}
