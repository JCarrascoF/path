"use client";

import * as React from "react";

export type BadgeVariant = "neutral" | "accent" | "success" | "warning" | "danger" | "custom";

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  neutral: "bg-surface-subtle text-ink-secondary",
  accent: "bg-accent-soft text-accent-ink",
  success: "bg-emerald-500/12 text-success",
  warning: "bg-amber-500/12 text-warning",
  danger: "bg-red-500/12 text-danger",
  custom: "",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

/**
 * Shared compact pill/badge primitive (11px label).
 */
export function Badge({ variant = "neutral", className = "", ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${BADGE_VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
