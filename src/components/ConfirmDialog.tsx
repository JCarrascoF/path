"use client";

import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";
import { useI18n } from "@/lib/i18n";

type ConfirmDialogProps = {
  title: string;
  body: React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isPending?: boolean;
};

export default function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  isPending = false,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog onClose={onCancel} closeDisabled={isPending} ariaLabel={title}>
      <h2 className="mb-2 text-base font-semibold text-ink-primary">{title}</h2>
      <div className="mb-4 text-sm text-ink-secondary">{body}</div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="md" onClick={onCancel} disabled={isPending}>
          {t("common.cancel")}
        </Button>
        <Button variant="danger" size="md" onClick={onConfirm} disabled={isPending}>
          {confirmLabel ?? t("common.delete")}
        </Button>
      </div>
    </Dialog>
  );
}
