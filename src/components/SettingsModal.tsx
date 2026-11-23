"use client";

import { X } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { useI18n, type Locale } from "@/lib/i18n";
import { useThemePreference, type ThemePreference } from "@/lib/theme";

export function openSettingsModal() {
  window.dispatchEvent(new Event("path:open-settings"));
}

export default function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { locale, setLocale, t } = useI18n();
  const [themePref, setThemePref] = useThemePreference();

  if (!open) return null;

  return (
    <Dialog onClose={onClose} ariaLabel={t("settings.title")}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink-primary">
          {t("settings.title")}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label={t("settings.close")}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-4">
        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.language")}</span>
          <Select
            aria-label={t("settings.language")}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="w-40"
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </Select>
        </label>

        <label className="flex items-center justify-between gap-4 text-sm text-ink-secondary">
          <span>{t("settings.theme")}</span>
          <Select
            aria-label={t("settings.theme")}
            value={themePref}
            onChange={(e) => setThemePref(e.target.value as ThemePreference)}
            className="w-40"
          >
            <option value="system">{t("settings.theme.system")}</option>
            <option value="light">{t("settings.theme.light")}</option>
            <option value="dark">{t("settings.theme.dark")}</option>
          </Select>
        </label>
      </div>

      <div className="mt-6 flex justify-end">
        <Button variant="primary" size="md" onClick={onClose}>
          {t("settings.close")}
        </Button>
      </div>
    </Dialog>
  );
}
