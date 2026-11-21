"use client";

import * as React from "react";
import { FOCUS_RING } from "./Button";

const BASE_FIELD =
  `rounded-md border border-subtle bg-surface-subtle text-ink-primary placeholder:text-ink-muted transition-colors focus-visible:border-default focus-visible:bg-surface ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-40`;

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  uiSize?: "xs" | "sm";
}

/**
 * Shared Input primitive with uniform border, surface, and focus-visible ring.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ uiSize = "sm", className = "", ...props }, ref) => {
    const sizeCls = uiSize === "xs" ? "px-2.5 py-1.5 text-xs" : "px-3 py-1.5 text-sm";
    return (
      <input
        ref={ref}
        className={`${BASE_FIELD} ${sizeCls} ${className}`}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

/**
 * Shared Textarea primitive.
 */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className = "", ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={`${BASE_FIELD} px-2.5 py-1.5 text-sm ${className}`}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  uiSize?: "xs" | "sm";
}

/**
 * Shared Select primitive.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ uiSize = "sm", className = "", ...props }, ref) => {
    const sizeCls = uiSize === "xs" ? "px-2 py-1.5 text-xs" : "px-2.5 py-1.5 text-sm";
    return (
      <select
        ref={ref}
        className={`${BASE_FIELD} ${sizeCls} ${className}`}
        {...props}
      />
    );
  }
);
Select.displayName = "Select";
