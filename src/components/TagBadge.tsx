"use client";

import * as React from "react";
import { Badge, type BadgeProps } from "@/components/ui/Badge";
import { getTagColorDef } from "@/lib/tagColors";

export interface TagBadgeProps extends Omit<BadgeProps, "variant"> {
  tag: { name: string; color?: string | null };
  luminanceCap?: number;
}

/**
 * Shared transversal tag pill that renders the tag's configured color
 * (respecting the user's luminance cap) with fallback to the app accent.
 */
export function TagBadge({
  tag,
  luminanceCap,
  className = "",
  style,
  children,
  ...props
}: TagBadgeProps) {
  const colorDef = getTagColorDef(tag.color ?? null, luminanceCap);
  return (
    <Badge
      variant={colorDef ? "custom" : "accent"}
      data-tag-color={tag.color ?? ""}
      style={colorDef ? { ...colorDef.pillStyle, ...style } : style}
      className={`${colorDef ? `border ${colorDef.pillClass}` : ""} ${className}`}
      {...props}
    >
      <span>{tag.name}</span>
      {children}
    </Badge>
  );
}
