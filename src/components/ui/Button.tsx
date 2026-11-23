"use client";

import * as React from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "link";
export type ButtonSize = "xs" | "sm" | "md" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-text-inverse shadow-sm hover:brightness-110 active:scale-[0.98]",
  secondary:
    "bg-surface-subtle text-ink-secondary border border-subtle shadow-sm hover:bg-surface-hover hover:text-ink-primary active:scale-[0.98]",
  ghost:
    "text-ink-muted hover:bg-surface-hover hover:text-ink-primary active:scale-[0.98]",
  danger:
    "bg-red-600 text-white shadow-sm hover:bg-red-700 active:scale-[0.98] dark:bg-red-600 dark:hover:bg-red-500",
  link:
    "text-ink-muted hover:text-ink-primary hover:underline",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "px-2 py-1 text-xs font-medium rounded-md",
  sm: "px-3 py-1.5 text-xs font-medium rounded-md",
  md: "px-3 py-1.5 text-sm font-medium rounded-md",
  icon: "p-1.5 rounded-md",
};

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

/**
 * Shared Button primitive with uniform variants, sizes, and keyboard focus ring.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "secondary", size = "sm", className = "", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={`inline-flex items-center justify-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
