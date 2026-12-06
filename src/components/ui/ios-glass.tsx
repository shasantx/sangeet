"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface IOSGlassProps {
  children: ReactNode;
  className?: string;
  pill?: boolean;
}

/**
 * Lightweight, GPU-accelerated iOS Gaussian blur surface with crisp hairline outline.
 * Replaces heavy SVG refraction filters for 120Hz scrolling and instant transitions.
 */
export function IOSGlass({ children, className, pill = false }: IOSGlassProps) {
  return (
    <div
      className={cn(
        "ios-glass",
        pill ? "rounded-full" : "rounded-2xl",
        className
      )}
    >
      {children}
    </div>
  );
}
