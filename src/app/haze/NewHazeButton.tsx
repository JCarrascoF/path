"use client";

import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";

/**
 * NewHazeButton — botón "+" independiente del AppSwitcher (capture.md §6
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
  const { t } = useI18n();

  const handleClick = () => {
    if (disabled) return;
    router.push("/haze");
  };

  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label={t("haze.new")}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleClick}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}
