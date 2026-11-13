"use client";

import { useRouter } from "next/navigation";

/**
 * NewHazeButton — botón "+" independiente del AppSwitcher (haze-capture-overlay.md
 * R38, R39). Abre un haze nuevo en `/haze`.
 *
 * - `disabled`: true en modo Capture (overlay activo, R32). En Capture el botón
 *   siempre está disabled; el flujo es Esc → Overview → "+" → nuevo haze.
 */
type NewHazeButtonProps = {
  disabled?: boolean;
};

export default function NewHazeButton({ disabled = false }: NewHazeButtonProps) {
  const router = useRouter();

  const handleClick = () => {
    if (disabled) return;
    router.push("/haze");
  };

  return (
    <button
      className="rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-sm font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
      aria-label="Nuevo haze"
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleClick}
    >
      +
    </button>
  );
}
