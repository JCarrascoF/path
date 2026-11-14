"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import HazeCapture from "./HazeCapture";

/**
 * Haze — `/haze` (haze nuevo) y `/haze?haze=<id>` (haze existente).
 *
 * Next 15 exige que `useSearchParams()` en una página se renderice dentro de un
 * `<Suspense>` boundary: sin él, `next build` falla en el prerender con
 * "useSearchParams() should be wrapped in a suspense boundary". El wrapper thin
 * de abajo es el único sitio que consulta `searchParams`; `HazeCapture` recibe
 * `openHazeId` como prop y no depende de `useSearchParams` directamente.
 *
 * `fallback={null}`: el estado de Overview persiste en `sessionStorage`
 * (capture.md §6 R27) y el overlay grisea la superficie, así que un fallback
 * visual sería ruido innecesario.
 */
function HazeCaptureWithSearchParams() {
  const searchParams = useSearchParams();
  return <HazeCapture openHazeId={searchParams.get("haze")} />;
}

export default function HazeCapturePage() {
  return (
    <Suspense fallback={null}>
      <HazeCaptureWithSearchParams />
    </Suspense>
  );
}
