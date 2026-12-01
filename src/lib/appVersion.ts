import pkg from "../../package.json";

export const CLIENT_VERSION = pkg.version;

export type VersionCheckResult =
  | { status: "up-to-date"; serverVersion: string }
  | { status: "update-available"; serverVersion: string }
  | { status: "error" };

/**
 * Fetches `/api/health` with `no-store` and compares the server version against
 * the running client bundle version.
 */
export async function checkServerVersion(): Promise<VersionCheckResult> {
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) return { status: "error" };
    const data = (await res.json()) as { version?: unknown };
    if (typeof data.version !== "string") return { status: "error" };
    if (data.version !== CLIENT_VERSION) {
      return { status: "update-available", serverVersion: data.version };
    }
    return { status: "up-to-date", serverVersion: data.version };
  } catch {
    return { status: "error" };
  }
}

/**
 * Clears Cache Storage entries, requests a Service Worker update when
 * registered, and reloads the current page.
 */
export async function reloadWithAppUpdate(): Promise<void> {
  try {
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update()));
    }
  } catch {
    /* ignore cache/SW errors and proceed with reload */
  }
  window.location.reload();
}
