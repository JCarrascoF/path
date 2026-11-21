"use client";

import { useEffect } from "react";

type DialogProps = {
  open?: boolean;
  onClose: () => void;
  closeDisabled?: boolean;
  ariaLabel?: string;
  align?: "center" | "top";
  className?: string;
  children: React.ReactNode;
};

/**
 * Shared modal dialog backdrop & surface with Esc and backdrop-click dismissal.
 */
export function Dialog({
  open = true,
  onClose,
  closeDisabled = false,
  ariaLabel,
  align = "center",
  className = "w-96 p-5",
  children,
}: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !closeDisabled) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeDisabled, onClose]);

  if (!open) return null;

  const alignCls = align === "top" ? "items-start pt-32" : "items-center";

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-black/30 ${alignCls}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`rounded-lg border border-subtle bg-surface shadow-lg ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
