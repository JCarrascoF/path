"use client";

import { Maximize2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";

/**
 * FullscreenButton — botón de pantalla completa de la barra superior (capture.md §3, R11).
 * Efímero de sesión: no persiste.
 */
type Props = {
  fullscreen: boolean;
  onToggle: () => void;
};

export default function FullscreenButton({ fullscreen, onToggle }: Props) {
  const { t } = useI18n();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onToggle}
      aria-label={fullscreen ? t("haze.exitFullscreen") : t("haze.fullscreen")}
      aria-pressed={fullscreen}
    >
      {fullscreen ? (
        <X className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}
