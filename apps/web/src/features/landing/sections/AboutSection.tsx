"use client";

import { ABOUT_FAMILY_QUESTIONS } from "../content/landingContent";
import { EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";

/**
 * Section 2 — About NaviSuRe: Translucent editorial narrative band preserving
 * ambient canvas continuity while pairing sticky thesis copy with inquiry rows.
 */
export function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-20 border-y border-border/75 bg-surface/55 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <SectionStagger className="space-y-5 lg:sticky lg:top-24">
            <EditorialReveal>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                Why NaviSuRe Exists
              </p>
            </EditorialReveal>

            <HeadlineWordReveal
              as="h2"
              id="about-heading"
              text="Life protection starts with your family's reality — not a generic multiplier."
              className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
            />

            <EditorialReveal>
              <p className="text-base leading-relaxed text-muted-foreground">
                Most people recognize that life insurance matters, yet struggle with scattered
                terms, arbitrary &ldquo;10× salary&rdquo; shortcuts, and dense policy brochures.
                Choosing protection responsibly starts by organizing your household&apos;s
                obligations, savings, and affordability first.
              </p>
            </EditorialReveal>

            <EditorialReveal>
              <div className="rounded-xl border border-border bg-card/90 p-4 text-xs leading-relaxed text-muted-foreground shadow-xs">
                <strong className="font-semibold text-foreground">Navigation + Assurance:</strong>{" "}
                Navigation brings financial structure to life decisions; Assurance turns policy
                clauses and protection assumptions into clear evidence you can verify.
              </div>
            </EditorialReveal>
          </SectionStagger>
        </div>

        <div className="lg:col-span-7">
          <SectionStagger>
            <ol className="divide-y divide-border/80 border-y border-border/80">
              {ABOUT_FAMILY_QUESTIONS.map((item) => (
                <EditorialReveal
                  key={item.number}
                  as="li"
                  className="group grid gap-2 px-2 py-5 transition-colors hover:bg-card/55 sm:grid-cols-12 sm:gap-4 sm:px-3"
                >
                  <span className="font-mono text-xs font-semibold text-primary sm:col-span-1 sm:pt-1 dark:text-accent">
                    {item.number}
                  </span>
                  <div className="space-y-1 sm:col-span-11">
                    <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary dark:group-hover:text-accent">
                      {item.question}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{item.insight}</p>
                  </div>
                </EditorialReveal>
              ))}
            </ol>
          </SectionStagger>
        </div>
      </div>
    </section>
  );
}
