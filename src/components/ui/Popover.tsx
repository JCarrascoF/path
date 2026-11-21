"use client";

import * as React from "react";

/**
 * Shared elevated popover surface for dropdowns and contextual menus.
 */
export const Popover = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className = "", ...props }, ref) => {
  return (
    <div
      ref={ref}
      className={`rounded-lg border border-subtle bg-surface shadow-lg ${className}`}
      {...props}
    />
  );
});

Popover.displayName = "Popover";
