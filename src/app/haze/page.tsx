"use client";

import { useRef } from "react";
import HazeCapture from "./HazeCapture";
import { SearchParams, useSearchParam } from "@/components/SearchParams";

/**
 * Haze — `/haze` (new haze) and `/haze?haze=<id>` (existing haze).
 *
 * `searchParams` access goes through `@/components/SearchParams`, which supplies
 * the `<Suspense>` boundary Next 15 requires
 * (docs/product/spec/search-params-suspense.md R7/R8). `HazeCapture` receives
 * `openHazeId` as a prop and does not depend on navigation hooks.
 */
function HazeCaptureRoute() {
  // Swipe viewport: this page's subtree inside the persistent haze layout
  // (mobile-usability.md R9). `pointer-events-none` defers events to the
  // persistent layout beneath; `relative` keeps the wrapper in flow.
  const viewportRef = useRef<HTMLDivElement | null>(null);
  return (
    <div
      ref={viewportRef}
      data-testid="haze-capture-viewport"
      className="pointer-events-none relative h-full [&_*]:pointer-events-auto"
    >
      <HazeCapture openHazeId={useSearchParam("haze")} viewportRef={viewportRef} />
    </div>
  );
}

export default function HazeCapturePage() {
  return (
    <SearchParams>
      <HazeCaptureRoute />
    </SearchParams>
  );
}
