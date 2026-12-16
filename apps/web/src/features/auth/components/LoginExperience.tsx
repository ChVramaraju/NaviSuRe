"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRef } from "react";
import { LocaleSwitcher } from "@/components/navigation/locale-switcher";
import { ThemeToggle } from "@/components/navigation/theme-toggle";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { LoginAmbientCanvas } from "./LoginAmbientCanvas";
import { LoginAuthCard } from "./LoginAuthCard";
import { LoginIllustrationStage } from "./LoginIllustrationStage";

export interface LoginExperienceProps {
  initialAuthError?: string | null;
  initialNextPath?: string | null;
}

export function LoginExperience({
  initialAuthError = null,
  initialNextPath = null,
}: LoginExperienceProps = {}) {
  const visualStageRef = useRef<HTMLElement | null>(null);

  return (
    <div className="relative min-h-screen overflow-x-clip text-foreground">
      {/* Unified Atmospheric Backdrop (z-0):
          - Light Mode: frozen full-bleed Deep Burgundy -> Muted Plum -> Dusty Rose -> Warm Ivory atmosphere.
          - Dark Mode: continuous full-bleed Deep Burgundy -> Dark Muted Plum -> Nocturnal Canvas (#171213). */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Light Mode Seamless Multi-Layer Atmospheric Canvas — Desktop (Horizontal/Diagonal Sweep) */}
        <div
          className="absolute inset-0 hidden lg:block dark:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 46% 62% at 29% 48%, rgba(92, 24, 52, 0.78) 0%, rgba(52, 10, 28, 0.34) 55%, transparent 100%)",
              "radial-gradient(ellipse 44% 72% at 62% 38%, rgba(128, 97, 124, 0.28) 0%, transparent 72%)",
              "radial-gradient(ellipse 36% 48% at 79% 52%, rgba(216, 185, 145, 0.34) 0%, rgba(216, 185, 145, 0.1) 54%, transparent 100%)",
              "radial-gradient(ellipse 42% 52% at 86% 88%, rgba(113, 59, 74, 0.22) 0%, transparent 76%)",
              "linear-gradient(108deg, #210813 0%, #3A0D20 26%, #561E34 45%, #713B4A 59%, #99717F 72%, #C9B1AA 85%, #E7D6CD 95%, #F2E6DC 100%)",
            ].join(", "),
          }}
        />

        {/* Light Mode Seamless Vertical Atmospheric Canvas — Tablet & Mobile Portrait */}
        <div
          className="absolute inset-0 block lg:hidden dark:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 80% 42% at 50% 24%, rgba(92, 24, 52, 0.74) 0%, rgba(52, 10, 28, 0.3) 58%, transparent 100%)",
              "radial-gradient(ellipse 75% 42% at 50% 72%, rgba(216, 185, 145, 0.26) 0%, transparent 72%)",
              "linear-gradient(180deg, #210813 0%, #3A0D20 22%, #5E263B 38%, #8F6777 52%, #C9B1AA 68%, #E7D6CD 84%, #F2E6DC 100%)",
            ].join(", "),
          }}
        />

        {/* Dark Mode Seamless Multi-Layer Atmospheric Canvas — Desktop (Horizontal/Diagonal Sweep) */}
        <div
          className="absolute inset-0 hidden dark:lg:block"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 46% 62% at 29% 48%, rgba(84, 20, 46, 0.72) 0%, rgba(52, 10, 28, 0.32) 56%, transparent 100%)",
              "radial-gradient(ellipse 44% 68% at 60% 42%, rgba(128, 97, 124, 0.22) 0%, transparent 74%)",
              "radial-gradient(ellipse 38% 52% at 79% 50%, rgba(158, 86, 106, 0.16) 0%, rgba(216, 185, 145, 0.08) 46%, transparent 100%)",
              "radial-gradient(ellipse 44% 52% at 84% 88%, rgba(128, 97, 124, 0.14) 0%, transparent 76%)",
              "linear-gradient(108deg, #1A0710 0%, #310B1B 24%, #3B1325 42%, #331926 57%, #291D24 72%, #20181C 86%, #171213 100%)",
            ].join(", "),
          }}
        />

        {/* Dark Mode Seamless Vertical Atmospheric Canvas — Tablet & Mobile Portrait */}
        <div
          className="absolute inset-0 hidden dark:block dark:lg:hidden"
          style={{
            backgroundImage: [
              "radial-gradient(ellipse 80% 42% at 50% 24%, rgba(84, 20, 46, 0.7) 0%, rgba(52, 10, 28, 0.28) 58%, transparent 100%)",
              "radial-gradient(ellipse 74% 46% at 50% 72%, rgba(128, 97, 124, 0.18) 0%, rgba(158, 86, 106, 0.1) 50%, transparent 100%)",
              "linear-gradient(180deg, #1A0710 0%, #340A1C 22%, #3A1527 38%, #2E1E27 54%, #211A1C 72%, #171213 100%)",
            ].join(", "),
          }}
        />
      </div>

      {/* Layer B: Full-Viewport Continuous Ambient Navigation Canvas (z-10, non-interactive) */}
      <LoginAmbientCanvas visualStageRef={visualStageRef} />

      <a
        href="#login-form"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground"
      >
        Skip to sign-in form
      </a>

      {/* Compact Mobile & Tablet Header (hidden on Desktop lg+) */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/85 px-3 py-2.5 backdrop-blur-md sm:px-5 lg:hidden">
        <Link
          href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
          className="inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-foreground"
        >
          <BrandEmblem size="sm" priority className="[&_img]:h-7" />
          <span className="font-display text-base">NaviSuRe</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <ThemeToggle />
          <LocaleSwitcher />
          <Link
            href={process.env.NEXT_PUBLIC_SERVICE_MODE === "live" ? "/?landing=1" : "/"}
            aria-label="Back to landing page"
            className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground hover:bg-elevated"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
        </div>
      </header>

      {/* Foreground Split-Screen Grid (no isolating z-index so z-0 backdrop stays behind z-10 ambient canvas) */}
      <div className="relative grid min-h-[calc(100vh-52px)] grid-cols-1 lg:min-h-screen lg:grid-cols-[minmax(0,1.16fr)_minmax(420px,0.84fr)]">
        {/* Left Visual Panel: mobile/tablet atmospheric burgundy band sits at z-0 behind z-10 ambient canvas */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(180deg,#2D0918_0%,#4B152B_62%,#713B4A_84%,rgba(153,113,127,0.35)_95%,transparent_100%)] dark:bg-none lg:hidden"
          />
          <LoginIllustrationStage ref={visualStageRef} />
        </div>

        {/* Right Panel: Theme Controls + Calm Frosted Auth Card + Honest Preview Disclosure */}
        <main
          id="login-form"
          className="relative z-20 flex flex-col justify-between bg-transparent px-4 py-5 sm:px-8 sm:py-7 lg:px-10 lg:py-7"
        >
          <div className="hidden items-center justify-end gap-2.5 lg:flex">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>

          <div className="my-auto flex w-full items-center justify-center py-2 sm:py-4">
            <LoginAuthCard
              initialAuthError={initialAuthError}
              initialNextPath={initialNextPath}
            />
          </div>

          <footer className="mx-auto w-full max-w-[440px] rounded-lg border border-[#8E7977]/28 bg-[#F7F1EB]/86 px-3 py-2 text-center text-[11px] leading-relaxed text-[#463A39] backdrop-blur-sm dark:border-border/40 dark:bg-[#171213]/75 dark:text-muted-foreground lg:text-left">
            <span>
              NaviSuRe is a life-insurance discovery and digital advisory platform, not an
              underwriter.{" "}
            </span>
            <Link href="/register" className="font-medium text-foreground underline">
              Privacy &amp; Consent Notice
            </Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
