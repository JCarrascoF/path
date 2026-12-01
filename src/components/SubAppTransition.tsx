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

const SWIPE_SETTLE_MS = 340;
const BOUNCE_MS = 360;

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

  const clearBounceTimer = useCallback(() => {
    if (bounceTimerRef.current) {
      clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
  }, []);

  const setSwipePreview = useCallback(
    (preview: SwipePreview | null) => {
      clearBounceTimer();
      setSwipePreviewState(preview);
    },
    [clearBounceTimer]
  );

  const cancelSwipePreview = useCallback(
    (dir: "next" | "prev") => {
      clearBounceTimer();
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
    [clearBounceTimer]
  );

  const startTransition = useCallback(
    (target: SubAppKey, commit?: SwipeCommitState) => {
      clearBounceTimer();
      setSwipePreviewState(null);
      setRouteSettled(false);
      setTransitionState({
        target,
        commit: commit ?? null,
        startedAt: performance.now(),
        fromPath: pathname,
      });
    },
    [clearBounceTimer, pathname]
  );

  useEffect(() => {
    if (!transitionState) return;
    const root = document.documentElement;
    root.dataset.app = transitionState.target;
    const topbarBg = getComputedStyle(root).getPropertyValue("--topbar-bg").trim();
    if (topbarBg) {
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((el) => el.setAttribute("content", topbarBg));
    }
  }, [transitionState]);

  useEffect(() => {
    if (!transitionState) return;
    const reachedTarget =
      pathname.startsWith(`/${transitionState.target}`) ||
      pathname !== transitionState.fromPath;
    if (!reachedTarget) return;

    setRouteSettled(true);
    if (!transitionState.commit) {
      setTransitionState(null);
      return;
    }
    const elapsed = performance.now() - transitionState.startedAt;
    const remaining = Math.max(0, SWIPE_SETTLE_MS - elapsed);
    const timer = setTimeout(() => setTransitionState(null), remaining);
    return () => clearTimeout(timer);
  }, [pathname, transitionState]);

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
          data-app={swipePreview.target}
          data-testid="subapp-swipe-preview"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 flex flex-col bg-canvas shadow-2xl"
          style={{
            transform: `translateX(${Math.round(swipePreview.offsetX)}px)`,
            opacity: swipePreview.opacity,
            willChange: "transform, opacity",
            transition: swipePreview.bouncingBack
              ? "transform 0.34s var(--motion-nav-ease, cubic-bezier(0.25, 0.1, 0.25, 1)), opacity 0.34s ease-out"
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
              className="fixed inset-0 z-40 bg-canvas"
            />
          )}
          <div
            data-app={transitionTarget}
            data-testid="subapp-transition-skeleton"
            aria-busy="true"
            style={transitionStyle}
            className={`fixed inset-0 z-50 flex flex-col bg-canvas shadow-2xl ${transitionAnimClass} ${
              routeSettled ? "pointer-events-none" : ""
            }`}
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
