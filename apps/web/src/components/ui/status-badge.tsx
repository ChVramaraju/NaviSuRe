import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type BadgeTone = "neutral" | "accent" | "warning" | "error" | "info" | "success";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-border-interactive bg-elevated text-foreground",
  accent: "border-transparent bg-accent text-accent-foreground",
  warning: "border-transparent bg-[var(--nsr-warning-bg)] text-[var(--nsr-warning-text)]",
  error: "border-transparent bg-[var(--nsr-error-bg)] text-[var(--nsr-error-text)]",
  info: "border-transparent bg-[var(--nsr-info-bg)] text-[var(--nsr-info-text)]",
  success: "border-transparent bg-[var(--nsr-success-bg)] text-[var(--nsr-success-text)]",
};

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function StatusBadge({ tone = "neutral", className, ...props }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  );
}
