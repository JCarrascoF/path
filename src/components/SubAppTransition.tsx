"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { usePathname } from "next/navigation";

export type SubAppKey = "haze" | "ground" | "summit";

const APP_LABELS: Record<SubAppKey, string> = {
  haze: "Haze",
  ground: "Ground",
  summit: "Summit",
};

export type SwipePreview = {
  target: SubAppKey;
  dir: "next" | "prev";
  progress: number;
  offsetX: number;
  opacity: number;
  bouncingBack?: boolean;
};

export type SwipeCommitState = {
  dir: "next" | "prev";
  offset: number;
  opacity: number;
};

type SubAppTransitionContextValue = {
  startTransition: (target: SubAppKey, commit?: SwipeCommitState) => void;
  setSwipePreview: (preview: SwipePreview | null) => void;
  cancelSwipePreview: (dir: "next" | "prev") => void;
};

const SubAppTransitionContext = createContext<SubAppTransitionContextValue>({
  startTransition: () => {},
  setSwipePreview: () => {},
  cancelSwipePreview: () => {},
});

export function useSubAppTransition() {
  return useContext(SubAppTransitionContext);
}

function SubAppSkeleton({ target }: { target: SubAppKey }) {
  if (target === "haze") {
    return (
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="h-[min(65vh,520px)] w-[min(92vw,600px)] animate-pulse rounded-xl border border-subtle bg-surface p-5 shadow-xl">
          <div className="h-5 w-1/3 rounded bg-surface-hover" />
          <div className="mt-4 space-y-2.5">
            <div className="h-3.5 w-full rounded bg-surface-hover" />
            <div className="h-3.5 w-5/6 rounded bg-surface-hover" />
            <div className="h-3.5 w-2/3 rounded bg-surface-hover" />
          </div>
        </div>
      </div>
    );
  }

  if (target === "ground") {
    return (
      <div className="flex-1 p-2 md:p-4">
        <div className="h-full animate-pulse rounded-xl border border-subtle bg-surface p-4 shadow-sm">
          <div className="h-7 w-1/2 rounded bg-surface-hover" />
          <div className="mt-5 space-y-3">
            <div className="h-3.5 w-full rounded bg-surface-hover" />
            <div className="h-3.5 w-11/12 rounded bg-surface-hover" />
            <div className="h-3.5 w-4/5 rounded bg-surface-hover" />
            <div className="h-3.5 w-3/4 rounded bg-surface-hover" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex gap-2 border-b border-subtle bg-surface px-4 py-2">
        <div className="h-7 flex-1 animate-pulse rounded-md bg-surface-hover" />
        <div className="h-7 w-20 animate-pulse rounded-md bg-surface-hover" />
      </div>
      <div className="flex flex-1 gap-3 overflow-hidden p-4">
        {[0, 1].map((col) => (
          <div
            key={col}
            className="flex w-72 shrink-0 animate-pulse flex-col gap-2 rounded-xl border border-subtle bg-surface p-3"
          >
            <div className="h-4 w-1/2 rounded bg-surface-hover" />
            <div className="h-16 rounded-md bg-surface-hover" />
            <div className="h-16 rounded-md bg-surface-hover" />
            <div className="h-12 rounded-md bg-surface-hover" />
          </div>
        ))}
      </div>
    </div>
  );
}

const SWIPE_SETTLE_MS = 380;
const FADE_OUT_MS = 320;
const BOUNCE_MS = 360;

function parseCssColor(raw: string): [number, number, number] | null {
  const s = raw.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return null;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function SubAppTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [transitionState, setTransitionState] = useState<{
    target: SubAppKey;
    commit: SwipeCommitState | null;
    startedAt: number;
    fromPath: string;
  } | null>(null);
  const [routeSettled, setRouteSettled] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [swipePreview, setSwipePreviewState] = useState<SwipePreview | null>(
    null
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const previewPosRef = useRef<{ offsetX: number; opacity: number }>({
    offsetX: 0,
    opacity: 1,
  });
  const colorPairRef = useRef<{
    target: SubAppKey;
    from: [number, number, number];
    to: [number, number, number];
  } | null>(null);

  const clearRootBgOverride = useCallback((restoreMeta = false) => {
    colorPairRef.current = null;
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.transition = "";
    root.style.backgroundColor = "";
    document.body.style.transition = "";
    document.body.style.backgroundColor = "";
    if (restoreMeta) {
      const topbarBg = getComputedStyle(root).getPropertyValue("--topbar-bg").trim();
      if (topbarBg) {
        document
          .querySelectorAll('meta[name="theme-color"]')
          .forEach((el) => el.setAttribute("content", topbarBg));
      }
    }
  }, []);

  const clearBounceTimer = useCallback(() => {
    if (bounceTimerRef.current) {
      clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
  }, []);

  const setSwipePreview = useCallback(
    (preview: SwipePreview | null) => {
      clearBounceTimer();
      if (!preview) {
        clearRootBgOverride(true);
        setSwipePreviewState(null);
        return;
      }
      previewPosRef.current = {
        offsetX: preview.offsetX,
        opacity: preview.opacity,
      };
      if (previewRef.current && !preview.bouncingBack) {
        previewRef.current.style.transition = "none";
        previewRef.current.style.transform = `translate3d(${preview.offsetX}px, 0, 0)`;
        previewRef.current.style.opacity = String(preview.opacity);

        if (typeof document !== "undefined") {
          const root = document.documentElement;
          if (!colorPairRef.current || colorPairRef.current.target !== preview.target) {
            const fromRgb = parseCssColor(
              getComputedStyle(root).getPropertyValue("--topbar-bg")
            );
            const toRgb = parseCssColor(
              getComputedStyle(previewRef.current).getPropertyValue("--topbar-bg")
            );
            if (fromRgb && toRgb) {
              colorPairRef.current = {
                target: preview.target,
                from: fromRgb,
                to: toRgb,
              };
            }
          }
          if (colorPairRef.current) {
            const mixed = lerpRgb(
              colorPairRef.current.from,
              colorPairRef.current.to,
              Math.max(0, Math.min(1, preview.progress))
            );
            root.style.transition = "none";
            root.style.backgroundColor = mixed;
            document.body.style.transition = "none";
            document.body.style.backgroundColor = mixed;
            document
              .querySelectorAll('meta[name="theme-color"]')
              .forEach((el) => el.setAttribute("content", mixed));
          }
        }
      }
      setSwipePreviewState((cur) => {
        if (
          cur &&
          cur.target === preview.target &&
          cur.dir === preview.dir &&
          Boolean(cur.bouncingBack) === Boolean(preview.bouncingBack)
        ) {
          return cur;
        }
        return preview;
      });
    },
    [clearBounceTimer, clearRootBgOverride]
  );

  const cancelSwipePreview = useCallback(
    (dir: "next" | "prev") => {
      clearBounceTimer();
      clearRootBgOverride(true);
      const vw = typeof window !== "undefined" ? window.innerWidth || 375 : 375;
      setSwipePreviewState((cur) => {
        if (!cur) return null;
        return {
          ...cur,
          dir,
          offsetX: dir === "next" ? vw : -vw,
          opacity: 0,
          bouncingBack: true,
        };
      });
      bounceTimerRef.current = setTimeout(() => {
        setSwipePreviewState(null);
        bounceTimerRef.current = null;
      }, BOUNCE_MS);
    },
    [clearBounceTimer, clearRootBgOverride]
  );

  const startTransition = useCallback(
    (target: SubAppKey, commit?: SwipeCommitState) => {
      clearBounceTimer();
      clearRootBgOverride(false);
      setSwipePreviewState(null);
      setRouteSettled(false);
      setFadingOut(false);
      if (typeof document !== "undefined") {
        const root = document.documentElement;
        root.dataset.app = target;
        const topbarBg = getComputedStyle(root).getPropertyValue("--topbar-bg").trim();
        if (topbarBg) {
          document
            .querySelectorAll('meta[name="theme-color"]')
            .forEach((el) => el.setAttribute("content", topbarBg));
        }
      }
      setTransitionState({
        target,
        commit: commit ?? null,
        startedAt: performance.now(),
        fromPath: pathname,
      });
    },
    [clearBounceTimer, clearRootBgOverride, pathname]
  );

  useEffect(() => {
    if (!transitionState) return;
    const reachedTarget =
      pathname.startsWith(`/${transitionState.target}`) ||
      pathname !== transitionState.fromPath;
    if (!reachedTarget) return;

    setRouteSettled(true);
    if (reducedMotion) {
      setTransitionState(null);
      setFadingOut(false);
      return;
    }
    const elapsed = performance.now() - transitionState.startedAt;
    const settleDelay = transitionState.commit
      ? Math.max(0, SWIPE_SETTLE_MS - elapsed)
      : 0;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    const settleTimer = setTimeout(() => {
      setFadingOut(true);
      fadeTimer = setTimeout(() => {
        setTransitionState(null);
        setFadingOut(false);
      }, FADE_OUT_MS);
    }, settleDelay);
    return () => {
      clearTimeout(settleTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [pathname, transitionState, reducedMotion]);

  useEffect(() => {
    if (!transitionState) return;
    const timer = setTimeout(() => setTransitionState(null), 2500);
    return () => clearTimeout(timer);
  }, [transitionState]);

  useEffect(() => clearBounceTimer, [clearBounceTimer]);

  const transitionTarget = transitionState?.target ?? null;
  const commit = transitionState?.commit ?? null;
  const transitionAnimClass = commit
    ? commit.dir === "next"
      ? "subapp-swipe-from-right"
      : "subapp-swipe-from-left"
    : reducedMotion
      ? ""
      : "subapp-transition-appear";
  const transitionStyle: CSSProperties | undefined = commit
    ? ({
        "--swipe-start-x": `${Math.round(commit.offset)}px`,
        "--swipe-start-opacity": String(commit.opacity),
      } as CSSProperties)
    : undefined;

  return (
    <SubAppTransitionContext.Provider
      value={{ startTransition, setSwipePreview, cancelSwipePreview }}
    >
      {children}

      {swipePreview && !transitionTarget && (
        <div
          ref={previewRef}
          data-app={swipePreview.target}
          data-testid="subapp-swipe-preview"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 flex flex-col overflow-hidden rounded-2xl bg-canvas shadow-2xl ring-1 ring-black/5 dark:ring-white/10"
          style={{
            transform: `translate3d(${
              swipePreview.bouncingBack
                ? swipePreview.offsetX
                : previewPosRef.current.offsetX
            }px, 0, 0)`,
            opacity: swipePreview.bouncingBack
              ? swipePreview.opacity
              : previewPosRef.current.opacity,
            willChange: "transform, opacity",
            transition: swipePreview.bouncingBack
              ? "transform 0.36s var(--motion-nav-ease, cubic-bezier(0.22, 1, 0.36, 1)), opacity 0.36s ease-out"
              : "none",
          }}
        >
          <header className="topbar-safe relative flex items-center justify-between border-b border-subtle bg-topbar px-3 md:px-4">
            <div className="flex items-center gap-1.5 px-2 py-1 text-sm font-semibold text-ink-primary">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                width={28}
                height={28}
                className="h-7 w-7 shrink-0 object-contain"
              />
              <span>{APP_LABELS[swipePreview.target]}</span>
            </div>
            <span className="rounded-full bg-accent-soft px-3 py-0.5 text-xs font-semibold text-accent-ink">
              {APP_LABELS[swipePreview.target]}
            </span>
          </header>
          <SubAppSkeleton target={swipePreview.target} />
        </div>
      )}

      {transitionTarget && (
        <>
          {commit && (
            <div
              aria-hidden="true"
              className={`fixed inset-0 z-40 bg-canvas transition-opacity duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] ${
                fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
              }`}
            />
          )}
          <div
            data-app={transitionTarget}
            data-testid="subapp-transition-skeleton"
            aria-busy="true"
            style={transitionStyle}
            className={`fixed inset-0 z-50 flex flex-col overflow-hidden bg-canvas shadow-2xl transition-[opacity,border-radius] duration-[var(--motion-duration-normal)] ease-[var(--motion-ease-out)] ${
              commit && !routeSettled ? "rounded-2xl ring-1 ring-black/5 dark:ring-white/10" : "rounded-none"
            } ${transitionAnimClass} ${
              routeSettled ? "pointer-events-none" : ""
            } ${fadingOut ? "opacity-0" : "opacity-100"}`}
          >
          <header className="topbar-safe relative flex items-center justify-between border-b border-subtle bg-topbar px-3 md:px-4">
            <div className="flex items-center gap-1.5 px-2 py-1 text-sm font-semibold text-ink-primary">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt=""
                width={28}
                height={28}
                className="h-7 w-7 shrink-0 object-contain"
              />
              <span>{APP_LABELS[transitionTarget]}</span>
            </div>
            <div className="h-1.5 w-16 animate-pulse rounded-full bg-accent/60" />
          </header>
            <SubAppSkeleton target={transitionTarget} />
          </div>
        </>
      )}
    </SubAppTransitionContext.Provider>
  );
}
