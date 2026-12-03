"use client";

import { useCallback, useSyncExternalStore } from "react";

export type LinkPreviewMode = "off" | "compact" | "rich";

const LINK_PREVIEW_STORAGE_KEY = "path.linkPreviewMode";
const LINK_PREVIEW_DEFAULT_MODE: LinkPreviewMode = "compact";

export type ExternalLinkPreview = {
  kind: "external";
  url: string;
  domain: string;
  title: string;
  description?: string;
  image?: string;
  favicon?: string;
};

export type InternalLinkPreview = {
  kind: "internal";
  subApp: "ground" | "summit";
  url: string;
  title: string;
  context: string;
};

export type LinkPreviewData = ExternalLinkPreview | InternalLinkPreview;

let listeners: (() => void)[] = [];
let cachedMode: LinkPreviewMode | null = null;

function isValidMode(v: string | null): v is LinkPreviewMode {
  return v === "off" || v === "compact" || v === "rich";
}

function readStoredMode(): LinkPreviewMode {
  if (typeof window === "undefined") return LINK_PREVIEW_DEFAULT_MODE;
  try {
    const v = localStorage.getItem(LINK_PREVIEW_STORAGE_KEY);
    if (isValidMode(v)) return v;
  } catch {
    /* noop */
  }
  return LINK_PREVIEW_DEFAULT_MODE;
}

function getSnapshot(): LinkPreviewMode {
  if (cachedMode === null && typeof window !== "undefined") {
    cachedMode = readStoredMode();
  }
  return cachedMode ?? LINK_PREVIEW_DEFAULT_MODE;
}

function getServerSnapshot(): LinkPreviewMode {
  return LINK_PREVIEW_DEFAULT_MODE;
}

function subscribe(listener: () => void) {
  listeners.push(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LINK_PREVIEW_STORAGE_KEY) {
        cachedMode = readStoredMode();
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function setLinkPreviewMode(next: LinkPreviewMode) {
  cachedMode = next;
  try {
    localStorage.setItem(LINK_PREVIEW_STORAGE_KEY, next);
  } catch {
    /* noop */
  }
  listeners.forEach((l) => l());
}

export function useLinkPreviewMode(): [LinkPreviewMode, (next: LinkPreviewMode) => void] {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setMode = useCallback((next: LinkPreviewMode) => setLinkPreviewMode(next), []);
  return [mode, setMode];
}

// Client-side session cache (keyed by target URL).
const sessionCache = new Map<string, LinkPreviewData | null>();
const inflight = new Map<string, Promise<LinkPreviewData | null>>();

/**
 * Fetches link preview metadata from `/api/link-preview`, caching results
 * per URL for the current browser session. Returns `null` on failure.
 */
export async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  if (sessionCache.has(url)) {
    return sessionCache.get(url) ?? null;
  }
  const existing = inflight.get(url);
  if (existing) return existing;

  const promise = (async (): Promise<LinkPreviewData | null> => {
    try {
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        sessionCache.set(url, null);
        return null;
      }
      const data = (await res.json()) as LinkPreviewData;
      if (!data || !data.title) {
        sessionCache.set(url, null);
        return null;
      }
      sessionCache.set(url, data);
      return data;
    } catch {
      return null;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, promise);
  return promise;
}
