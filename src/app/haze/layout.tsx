import type { ReactNode } from "react";
import { OverviewView } from "./overview/OverviewView";

/**
 * Superficie persistente de Haze: `OverviewView` se monta una vez aquí y se
 * comparte entre `/haze` (Overview) y `/haze/capture` (Capture), así no se
 * remonta al navegar (el estado ya se conserva en `sessionStorage`, ver
 * capture.md R27 / overview.md R7). Los headers y el overlay de captura los
 * renderiza cada ruta; el offset `top-14` coincide con el `h-14` de ambos headers.
 */
export default function HazeLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="haze-layout-root"
      data-app="haze"
      className="relative h-dvh overflow-hidden bg-canvas"
    >
      <div
        data-testid="haze-overview-persistent"
        className="absolute inset-x-0 bottom-0 top-[calc(2.75rem+env(safe-area-inset-top))] flex flex-col overflow-hidden"
      >
        <OverviewView />
      </div>
      {children}
    </div>
  );
}
