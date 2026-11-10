"use client";

/**
 * FullscreenButton — botón ⛶/✕ de la barra superior (haze-view.md §R11, §I2).
 * Efímero de sesión: no persiste.
 */
type Props = {
  fullscreen: boolean;
  onToggle: () => void;
};

export default function FullscreenButton({ fullscreen, onToggle }: Props) {
  return (
    <button
      className="text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100"
      onClick={onToggle}
      aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
      aria-pressed={fullscreen}
    >
      {fullscreen ? "✕" : "⛶"}
    </button>
  );
}
