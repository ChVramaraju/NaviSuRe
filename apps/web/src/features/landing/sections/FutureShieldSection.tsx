"use client";

import { FutureShieldPreview } from "../components/FutureShieldPreview";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

/**
 * Section 4 — FutureShield: Unified ADR-001 translucent architectural showcase
 * highlighting hypothetical scenario simulation across both Light and Dark themes.
 */
export function FutureShieldSection() {
  return (
    <section
      id="futureshield"
      aria-labelledby="futureshield-heading"
      className="scroll-mt-20 border-y border-border/75 bg-elevated/35 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                FutureShield · Scenario Sensitivity
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              as="h2"
              id="futureshield-heading"
              text="See the possibilities before life changes test your plan."
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
            <EditorialReveal>
              <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                &ldquo;What happens to my family&apos;s financial future if my income stops or an
                unexpected responsibility appears?&rdquo; FutureShield helps families explore
                hypothetical income disruption, education costs, and living-expense shifts — calmly
                and honestly, without claiming to predict the future.
              </p>
            </EditorialReveal>
          </SectionStagger>

          <EditorialReveal standalone delay={0.14} className="lg:col-span-5">
            <div className="rounded-xl border border-border bg-card/90 p-4 text-xs leading-relaxed text-muted-foreground shadow-xs">
              <p className="font-semibold text-foreground">Preparedness Without Promises</p>
              <p className="mt-1">
                Sensitivity outputs examine how shortfalls and monthly budget margins move under
                hypothetical stress; they never promise crisis-proof premium affordability.
              </p>
            </div>
          </EditorialReveal>
        </div>

        <EditorialReveal standalone delay={0.16}>
          <FutureShieldPreview />
        </EditorialReveal>
      </div>
    </section>
  );
}
