"use client";

import * as React from "react";

/**
 * Shared empty/loading state message.
 */
export function EmptyState({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={`text-sm text-ink-muted ${className}`}>{children}</p>
  );
}

/**
 * Shared inline alert banner for visible error feedback.
 */
export function AlertBanner({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p role="alert" className={`text-xs text-danger ${className}`}>
      {children}
    </p>
  );
}
