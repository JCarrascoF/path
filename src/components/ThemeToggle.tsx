"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cycleThemePreference, useThemePreference } from "@/lib/theme";
import { useI18n } from "@/lib/i18n";

/**
 * Botón discreto de ciclo de tema en el header (theme.md R10):
 * system → light → dark → system.
 */
export default function ThemeToggle() {
  const [pref] = useThemePreference();
  const { t } = useI18n();

  const label =
    pref === "system"
      ? t("theme.cycle.system")
      : pref === "light"
        ? t("theme.cycle.light")
        : t("theme.cycle.dark");

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => cycleThemePreference()}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      data-theme-pref={pref}
    >
      {pref === "system" ? (
        <Monitor className="h-4 w-4" aria-hidden="true" />
      ) : pref === "light" ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}
