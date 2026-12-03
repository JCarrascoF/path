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
 * No swipe: the capture view does not participate in topbar swipe
 * navigation (mobile-usability.md R9).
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
