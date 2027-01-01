"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Copies a value as pretty-printed JSON to the clipboard and tracks a
 * transient "copied" feedback state (reset after 1800ms). Clipboard
 * failures are ignored silently.
 */
export function useCopyJson() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  const copy = useCallback(async (value: unknown) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in unsupported contexts.
    }
  }, []);

  return { copied, copy };
}
