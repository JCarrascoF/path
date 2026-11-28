export type HomeApp = "haze" | "ground" | "summit";

export const HOME_APP_STORAGE_KEY = "path.homeApp";
export const HOME_APP_COOKIE_NAME = "path.homeApp";

export const HOME_APP_PATHS: Record<HomeApp, string> = {
  haze: "/haze",
  ground: "/ground",
  summit: "/summit",
};

export function isHomeApp(value: string | null | undefined): value is HomeApp {
  return value === "haze" || value === "ground" || value === "summit";
}

export function getStoredHomeApp(): HomeApp {
  if (typeof window === "undefined") return "haze";
  try {
    const val = localStorage.getItem(HOME_APP_STORAGE_KEY);
    return isHomeApp(val) ? val : "haze";
  } catch {
    return "haze";
  }
}

export function setStoredHomeApp(app: HomeApp): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HOME_APP_STORAGE_KEY, app);
  } catch {
    // ignore storage errors
  }
  document.cookie = `${HOME_APP_COOKIE_NAME}=${app}; path=/; max-age=31536000; SameSite=Lax`;
}
