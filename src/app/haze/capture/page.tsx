"use client";

import HazeCapture from "../HazeCapture";
import { SearchParams, useSearchParam } from "@/components/SearchParams";

/**
 * Haze Capture — `/haze/capture` (new haze) and `/haze/capture?haze=<id>` (existing haze).
 *
 * `searchParams` access goes through `@/components/SearchParams`, which supplies
 * the `<Suspense>` boundary Next 15 requires
 * (docs/product/spec/search-params-suspense.md R7/R8). `HazeCapture` receives
 * `openHazeId` as a prop and does not depend on navigation hooks.
 *
 * Swipe viewport: `HazeCapture` owns its `<main>` (mobile-usability.md R9);
 * the capture chrome + card move with the finger while the persistent
 * OverviewView (behind the backdrop) stays in place.
 */
function HazeCaptureRoute() {
  return <HazeCapture openHazeId={useSearchParam("haze")} />;
}

export default function HazeCapturePage() {
  return (
    <SearchParams>
      <HazeCaptureRoute />
    </SearchParams>
  );
}
