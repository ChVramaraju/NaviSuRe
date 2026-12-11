"use client";

import { PolicyLensPreview } from "../components/PolicyLensPreview";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

/**
 * Section 5 — PolicyLens: Document intelligence showcase revealing source
 * excerpts alongside plain-language interpretation over open ambient canvas.
 */
export function PolicyLensSection() {
  return (
    <section
      id="policylens"
      aria-labelledby="policylens-heading"
      className="scroll-mt-20 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <SectionStagger className="space-y-4 lg:col-span-7">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                PolicyLens · Independent Document Understanding
              </p>
            </EditorialReveal>
            <HeadlineWordReveal
              as="h2"
              id="policylens-heading"
              text="Understand what a policy actually offers, excludes, and expects from you."
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />
          </SectionStagger>

          <EditorialReveal standalone delay={0.12} className="lg:col-span-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Before choosing coverage, headline payout amounts never tell the full story.
              PolicyLens separates verbatim wording from plain-language explanation and flags
              ambiguous text as requiring human review rather than guessing.
            </p>
          </EditorialReveal>
        </div>

        <EditorialReveal standalone delay={0.16}>
          <PolicyLensPreview />
        </EditorialReveal>
      </div>
    </section>
  );
}
