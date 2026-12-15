"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type ThemePreference = "system" | "light" | "dark";
export const THEME_STORAGE_KEY = "path.theme";

const QUERY = "(prefers-color-scheme: dark)";

let listeners: (() => void)[] = [];
let cachedPref: ThemePreference | null = null;

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "system" || v === "light" || v === "dark") return v;
  } catch {
    /* noop */
  }
  return "system";
}

function getPreferenceSnapshot(): ThemePreference {
  if (cachedPref === null && typeof window !== "undefined") {
    cachedPref = readStoredPreference();
  }
  return cachedPref ?? "system";
}

function getServerSnapshot(): ThemePreference {
  return "system";
}

function subscribe(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function setThemePreference(next: ThemePreference) {
  cachedPref = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    /* noop */
  }
  listeners.forEach((l) => l());
}

export function cycleThemePreference(): ThemePreference {
  const cur = getPreferenceSnapshot();
  const next: ThemePreference =
    cur === "system" ? "light" : cur === "light" ? "dark" : "system";
  setThemePreference(next);
  return next;
}

export function useThemePreference(): [ThemePreference, (next: ThemePreference) => void] {
  const pref = useSyncExternalStore(subscribe, getPreferenceSnapshot, getServerSnapshot);
  const setPref = useCallback((next: ThemePreference) => setThemePreference(next), []);
  return [pref, setPref];
}

/**
 * Devuelve `true` si el tema efectivo actual es oscuro leyendo síncronamente
 * la preferencia persistida y `prefers-color-scheme`.
 */
export function isEffectiveDark(): boolean {
  const pref = getPreferenceSnapshot();
  if (pref === "dark") return true;
  if (pref === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia(QUERY).matches;
}

/**
 * `true` si el tema efectivo actual es oscuro (manual `dark`, o `system` con
 * `prefers-color-scheme: dark`). Se actualiza sin recarga (theme.md R1–R2, R10–R12).
 */
export function usePrefersDark(): boolean {
  const [pref] = useThemePreference();
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(QUERY);
    setSystemDark(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  if (pref === "dark") return true;
  if (pref === "light") return false;
  return systemDark;
}

export const EDITOR_FONT_SIZE_STORAGE_KEY = "path.editorFontSize";
export const EDITOR_FONT_SIZE_DEFAULT = 16;
export const EDITOR_FONT_SIZE_MIN = 12;
export const EDITOR_FONT_SIZE_MAX = 24;

let fontListeners: (() => void)[] = [];
let cachedFontSize: number | null = null;

function clampFontSize(n: number): number {
  return Math.min(EDITOR_FONT_SIZE_MAX, Math.max(EDITOR_FONT_SIZE_MIN, Math.round(n)));
}

function readStoredFontSize(): number {
  if (typeof window === "undefined") return EDITOR_FONT_SIZE_DEFAULT;
  try {
    const v = localStorage.getItem(EDITOR_FONT_SIZE_STORAGE_KEY);
    if (v !== null) {
      const parsed = Number(v);
      if (Number.isFinite(parsed)) return clampFontSize(parsed);
    }
  } catch {
    /* noop */
  }
  return EDITOR_FONT_SIZE_DEFAULT;
}

function getFontSnapshot(): number {
  if (cachedFontSize === null && typeof window !== "undefined") {
    cachedFontSize = readStoredFontSize();
  }
  return cachedFontSize ?? EDITOR_FONT_SIZE_DEFAULT;
}

function getFontServerSnapshot(): number {
  return EDITOR_FONT_SIZE_DEFAULT;
}

function subscribeFont(listener: () => void) {
  fontListeners.push(listener);
  return () => {
    fontListeners = fontListeners.filter((l) => l !== listener);
  };
}

export function setEditorFontSize(next: number) {
  const clamped = clampFontSize(next);
  cachedFontSize = clamped;
  try {
    localStorage.setItem(EDITOR_FONT_SIZE_STORAGE_KEY, String(clamped));
  } catch {
    /* noop */
  }
  fontListeners.forEach((l) => l());
}

export function useEditorFontSize(): [number, (next: number) => void] {
  const size = useSyncExternalStore(subscribeFont, getFontSnapshot, getFontServerSnapshot);
  const setSize = useCallback((next: number) => setEditorFontSize(next), []);
  return [size, setSize];
}

/**
 * Fuente de contenido de lectura escalada por el tamaño de fuente del editor
 * (theme.md R15): `baseRem` × `--content-font-scale` (lo fija `providers.tsx`).
 */
export function contentFontStyle(baseRem = 1): { fontSize: string } {
  return { fontSize: `calc(${baseRem}rem * var(--content-font-scale))` };
}
