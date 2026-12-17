"use client";

import Image from "next/image";

export interface IntroReducedMotionProps {
  reason: "reduced_motion" | "webgl_fallback";
  onContinue: () => void;
}

/**
 * Accessible static/gentle brand reveal for users with `prefers-reduced-motion: reduce`
 * or environments without WebGL support. Displays the unaltered Image 2 composition cleanly
 * in both Light Mode and Dark Mode.
 */
export function IntroReducedMotion({ reason, onContinue }: IntroReducedMotionProps) {
  return (
    <div
      role="region"
      aria-label="NaviSuRe brand introduction"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background p-4 text-foreground sm:p-8"
    >
      <div className="w-full max-w-3xl space-y-6 text-center">
        <div className="overflow-hidden rounded-2xl border border-[#D8B991] bg-[#F7F1EB] shadow-lg">
          <Image
            src="/branding/navisure-full-reveal.png"
            alt="NaviSuRe — A platform that guides people towards suitable life protection and more confident decisions."
            width={1536}
            height={1024}
            priority
            className="block h-auto w-full object-contain"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <span className="text-xs text-muted-foreground">
            {reason === "reduced_motion"
              ? "Reduced-motion mode active — animation simplified."
              : "WebGL unavailable — displaying accessible brand reveal."}
          </span>
          <button
            type="button"
            onClick={onContinue}
            className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Continue to NaviSuRe
          </button>
        </div>
      </div>
    </div>
  );
}
