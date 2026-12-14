"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type AutoTagStatus } from "@/lib/api";

let activeAutoTagHazeId: string | null = null;
const activeListeners = new Set<() => void>();

export function setActiveAutoTagHazeId(nextId: string | null): void {
  if (activeAutoTagHazeId === nextId) return;
  activeAutoTagHazeId = nextId;
  for (const listener of activeListeners) listener();
}

let sharedStatus: AutoTagStatus | null = null;
let sharedConfigured = false;
let sharedEventSource: EventSource | null = null;
let sharedRefCount = 0;
let wasSharedBusy = false;
const statusListeners = new Set<() => void>();

function notifyStatusListeners() {
  for (const listener of statusListeners) listener();
}

function applyAutoTagStatus(next: AutoTagStatus) {
  sharedStatus = next;
  setActiveAutoTagHazeId(next.running ? next.currentHazeId : null);
  const busy = Boolean(next.running || next.reviewRunning);
  if (busy) {
    wasSharedBusy = true;
  } else if (wasSharedBusy) {
    wasSharedBusy = false;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("path:hazes-updated"));
    }
  }
  notifyStatusListeners();
}

function startSharedStream() {
  if (sharedEventSource || !sharedConfigured || typeof EventSource === "undefined") return;
  const es = new EventSource("/api/auto-tag/stream");
  es.onmessage = (event) => {
    try {
      const next = JSON.parse(event.data) as AutoTagStatus;
      applyAutoTagStatus(next);
    } catch {
      // Ignore malformed SSE payload.
    }
  };
  sharedEventSource = es;
}

function stopSharedStream() {
  if (!sharedEventSource) return;
  sharedEventSource.close();
  sharedEventSource = null;
  setActiveAutoTagHazeId(null);
}

/**
 * Subscribes to the shared `/api/auto-tag/stream` SSE status across Haze components.
 */
export function useAutoTagActivity() {
  const configured = useAutoTagConfigured();

  useEffect(() => {
    sharedConfigured = configured;
    if (!configured) {
      stopSharedStream();
      return;
    }
    sharedRefCount += 1;
    startSharedStream();
    void api.getAutoTagStatus().then(applyAutoTagStatus).catch(() => {});
    return () => {
      sharedRefCount = Math.max(0, sharedRefCount - 1);
      if (sharedRefCount === 0) {
        stopSharedStream();
      }
    };
  }, [configured]);

  const status = useSyncExternalStore(
    (cb) => {
      statusListeners.add(cb);
      return () => statusListeners.delete(cb);
    },
    () => sharedStatus,
    () => null
  );

  const refresh = useCallback(async () => {
    try {
      const next = await api.getAutoTagStatus();
      applyAutoTagStatus(next);
    } catch {
      // Ignore transient polling errors.
    }
  }, []);

  const clearRuns = useCallback(async () => {
    if (!configured) return;
    try {
      const next = await api.clearAutoTagRuns();
      applyAutoTagStatus(next);
    } catch {
      // Ignore transient errors.
    }
  }, [configured]);

  return { configured, status, refresh, clearRuns };
}

/**
 * Subscribes to the currently processing `currentHazeId` reported by the Overview SSE stream.
 */
export function useActiveAutoTagHazeId(): string | null {
  return useSyncExternalStore(
    (cb) => {
      activeListeners.add(cb);
      return () => activeListeners.delete(cb);
    },
    () => activeAutoTagHazeId,
    () => null
  );
}

/**
 * Returns whether local `path_ia` auto-tagging is configured (`jevConfigured || llmConfigured`).
 * Cached via React Query across all Haze components so `/api/auto-tag/config` is fetched once.
 */
export function useAutoTagConfigured(): boolean {
  const { data } = useQuery({
    queryKey: ["auto-tag-config"],
    queryFn: () => api.getAutoTagConfig(),
    staleTime: 60_000,
    retry: false,
  });
  return Boolean(data?.jevConfigured || data?.llmConfigured);
}

export function useAutoTagInspectorEnabled(): boolean {
  const { data } = useQuery({
    queryKey: ["auto-tag-config"],
    queryFn: () => api.getAutoTagConfig(),
    staleTime: 60_000,
    retry: false,
  });
  return Boolean(data?.inspectorEnabled);
}

/**
 * Polls `/api/auto-tag/status` until the background queue finishes or `timeoutMs` elapses.
 */
export async function waitForAutoTagIdle(timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    try {
      const status = await api.getAutoTagStatus();
      if (!status.running && status.queueLength === 0) return;
    } catch {
      return;
    }
  }
}
