"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { ProtectionBridgeVisual } from "../components/ProtectionBridgeVisual";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

/**
 * Section 1 — Hero: Immediate plain-language family protection narrative
 * with coordinated word-by-word typography reveal over the continuous ambient field.
 */
export function HeroSection() {
  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="scroll-mt-24 px-4 pt-6 pb-20 sm:px-6 lg:pt-12 lg:pb-28"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <SectionStagger immediate className="space-y-6 lg:col-span-6">
          <EditorialReveal immediate>
            <div className="inline-flex items-center gap-3 rounded-full border border-border bg-surface/90 py-1.5 pr-4 pl-2 shadow-xs">
              <span aria-hidden="true">
                <BrandEmblem size="sm" priority />
              </span>
              <span className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                NaviSuRe · Navigation + Assurance
              </span>
            </div>
          </EditorialReveal>

          <HeadlineWordReveal
            as="h1"
            id="hero-heading"
            immediate
            delay={0.08}
            text="Protect What Matters. Understand What Comes Next."
            className="font-display text-4xl font-medium tracking-[-0.025em] text-foreground sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06]"
          />

          <EditorialReveal immediate delay={0.22}>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              NaviSuRe helps individuals and families map financial responsibilities, estimate life
              protection gaps transparently, stress-test future changes with FutureShield, inspect
              policy clauses with PolicyLens, and connect with human advisors when needed.
            </p>
          </EditorialReveal>

          <EditorialReveal immediate delay={0.3}>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/register"
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-all hover:opacity-92"
              >
                Get Started
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="/#how-it-works"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border-interactive bg-surface/90 px-5 text-sm font-medium text-foreground transition-colors hover:bg-elevated"
              >
                Explore How It Works
              </Link>
            </div>
          </EditorialReveal>

          <EditorialReveal immediate delay={0.38}>
            <p className="max-w-lg border-l-2 border-accent pl-3.5 text-xs leading-relaxed text-muted-foreground">
              An independent discovery and advisory platform — NaviSuRe does not underwrite, issue,
              or guarantee insurance policies.
            </p>
          </EditorialReveal>
        </SectionStagger>

        <EditorialReveal standalone immediate className="lg:col-span-6">
          <ProtectionBridgeVisual />
        </EditorialReveal>
      </div>
    </section>
  );
}
