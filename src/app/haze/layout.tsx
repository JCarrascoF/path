import type { ReactNode } from "react";
import { OverviewView } from "./overview/OverviewView";

/**
 * Superficie persistente de Haze: `OverviewView` se monta una vez aquí y se
 * comparte entre `/haze` y `/haze/overview`, así no se remonta al navegar
 * (el estado ya se conserva en `sessionStorage`, ver capture.md R27 /
 * overview.md R7). Los headers y el overlay de captura los renderiza cada
 * ruta; el offset `top-14` coincide con el `h-14` de ambos headers.
 */
export default function HazeLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-testid="haze-layout-root"
      className="relative h-screen overflow-hidden bg-neutral-50 dark:bg-neutral-950"
    >
      <div
        data-testid="haze-overview-persistent"
        className="absolute inset-x-0 bottom-0 top-14 flex flex-col overflow-hidden"
      >
        <OverviewView />
      </div>
      {children}
    </div>
  );
}
