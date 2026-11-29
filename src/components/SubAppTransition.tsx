"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { usePathname } from "next/navigation";

export type SubAppKey = "haze" | "ground" | "summit";

const APP_LABELS: Record<SubAppKey, string> = {
  haze: "Haze",
  ground: "Ground",
  summit: "Summit",
};

type SwipePreview = {
  target: SubAppKey;
  progress: number;
};

type SubAppTransitionContextValue = {
  startTransition: (target: SubAppKey) => void;
  setSwipePreview: (preview: SwipePreview | null) => void;
};

const SubAppTransitionContext = createContext<SubAppTransitionContextValue>({
  startTransition: () => {},
  setSwipePreview: () => {},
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

export function SubAppTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [transitionTarget, setTransitionTarget] = useState<SubAppKey | null>(
    null
  );
  const [swipePreview, setSwipePreview] = useState<SwipePreview | null>(null);

  const startTransition = useCallback((target: SubAppKey) => {
    setSwipePreview(null);
    setTransitionTarget(target);
  }, []);

  useEffect(() => {
    if (!transitionTarget) return;
    if (pathname.startsWith(`/${transitionTarget}`)) {
      setTransitionTarget(null);
    }
  }, [pathname, transitionTarget]);

  useEffect(() => {
    if (!transitionTarget) return;
    const timer = setTimeout(() => setTransitionTarget(null), 2500);
    return () => clearTimeout(timer);
  }, [transitionTarget]);

  return (
    <SubAppTransitionContext.Provider
      value={{ startTransition, setSwipePreview }}
    >
      {children}

      {swipePreview && !transitionTarget && (
        <div
          data-app={swipePreview.target}
          aria-hidden="true"
          className="topbar-safe pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-center bg-topbar transition-opacity duration-75"
          style={{ opacity: Math.min(0.92, 0.25 + swipePreview.progress * 0.67) }}
        >
          <span className="rounded-full bg-accent-soft px-3 py-0.5 text-xs font-semibold text-accent-ink">
            {APP_LABELS[swipePreview.target]}
          </span>
        </div>
      )}

      {transitionTarget && (
        <div
          data-app={transitionTarget}
          data-testid="subapp-transition-skeleton"
          aria-busy="true"
          className="fixed inset-0 z-50 flex flex-col bg-canvas"
        >
          <header className="topbar-safe relative flex items-center justify-between border-b border-subtle bg-topbar px-3 transition-colors duration-200 md:px-4">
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
      )}
    </SubAppTransitionContext.Provider>
  );
}
