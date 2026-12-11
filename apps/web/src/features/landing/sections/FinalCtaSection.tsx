"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

/**
 * Section 9 — Final Call to Action: Calm brand-anchored closing invitation
 * over open ambient space linking directly into registration and sign-in routes.
 */
export function FinalCtaSection() {
  return (
    <section
      id="cta"
      aria-labelledby="final-cta-heading"
      className="scroll-mt-20 border-t border-border/75 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-4xl rounded-2xl border border-border bg-card/95 p-8 text-center shadow-md sm:p-12">
        <SectionStagger className="flex flex-col items-center">
          <EditorialReveal>
            <span aria-hidden="true" className="mb-4 inline-flex">
              <BrandEmblem size="md" />
            </span>
          </EditorialReveal>

          <EditorialReveal>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
              Begin at Your Own Pace
            </p>
          </EditorialReveal>

          <HeadlineWordReveal
            as="h2"
            id="final-cta-heading"
            text="Your family's financial future deserves thoughtful planning."
            className="mt-3 font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
          />

          <EditorialReveal>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
              Map your household responsibilities, explore transparent protection estimates, test
              future possibilities with FutureShield, and read policy wording with clarity before
              making any commitment.
            </p>
          </EditorialReveal>

          <EditorialReveal>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/register"
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                Get Started
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border-interactive bg-surface px-6 text-sm font-medium text-foreground transition-colors hover:bg-elevated"
              >
                Sign In
              </Link>
            </div>
          </EditorialReveal>
        </SectionStagger>
      </div>
    </section>
  );
}
