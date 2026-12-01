"use client";

import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";

/**
 * NewHazeButton — botón de nuevo haze independiente del AppSwitcher (capture.md §6
 * R25, R28). Abre un haze nuevo en `/haze/capture`.
 *
 * - `disabled`: true en modo Capture (overlay activo, R25). En Overview (`/haze`)
 *   se muestra como botón primario con etiqueta visible en desktop.
 */
type NewHazeButtonProps = {
  disabled?: boolean;
};

export default function NewHazeButton({ disabled = false }: NewHazeButtonProps) {
  const router = useRouter();
  const { t } = useI18n();

  const handleClick = () => {
    if (disabled) return;
    router.push("/haze/capture");
  };

  return (
    <Button
      variant={disabled ? "secondary" : "primary"}
      size={disabled ? "icon" : "sm"}
      aria-label={t("haze.new")}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleClick}
      className={disabled ? undefined : "px-2 md:px-3"}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      {!disabled && <span className="hidden md:inline">{t("haze.new")}</span>}
    </Button>
  );
}
