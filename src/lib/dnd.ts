import { MouseSensor, TouchSensor, useSensor, useSensors, type DropAnimation } from "@dnd-kit/core";

/**
 * Estándar transversal de Drag & Drop (tokens de `globals.css`).
 * Mantiene coherencia visual, física y de accesibilidad entre Summit y Ground.
 */
export const DND_SOURCE_CLASS = "opacity-40";
export const DND_CONTAINER_SOURCE_CLASS = "border-dashed opacity-40";
export const DND_DROP_RING_CLASS = "ring-2 ring-interactive-ring";
export const DND_DROP_TARGET_CLASS = "ring-2 ring-interactive-ring border-interactive/60 bg-interactive-soft";
export const DND_OVERLAY_CLASS =
  "rotate-1 scale-[1.02] cursor-grabbing border border-default bg-surface shadow-lg";
export const DND_TRANSITION_CLASS =
  "transition-[transform,opacity,box-shadow,border-color,background-color] duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-out)] motion-reduce:transition-none";

/**
 * Animación de aterrizaje alineada con `--motion-duration-normal` y `--motion-ease-out`.
 * Se desactiva automáticamente si `prefers-reduced-motion: reduce`.
 */
export function getDndDropAnimation(): DropAnimation | null {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return null;
  }
  return { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
}

/**
 * Sensores estándar: Mouse con umbral de 5 px y Touch con pulsación larga (250 ms)
 * para no secuestrar el scroll en táctil.
 */
export function useDndSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  );
}
