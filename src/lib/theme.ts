"use client";

import { useEffect, useState } from "react";

const QUERY = "(prefers-color-scheme: dark)";

/**
 * `true` si el SO está en dark (prefers-color-scheme: dark).
 * Se suscribe al `change` de la media query (R1: sin recarga).
 *
 * useState + useEffect (no useSyncExternalStore): el listener solo se
 * monta en client-side, evitando que la subscripción dependa del estado
 * de SSR/hidratación.
 */
export function usePrefersDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(QUERY);
    setDark(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return dark;
}
