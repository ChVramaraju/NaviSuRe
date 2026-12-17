"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { HOW_IT_WORKS_STEPS } from "../content/landingContent";
import { EDITORIAL_EASE, EditorialReveal, HeadlineWordReveal, SectionStagger } from "../motion/landingMotion";
import { cn } from "@/lib/cn";

/**
 * Section 6 — How NaviSuRe Works: Connected 5-step interactive progression rail
 * featuring an animated progress track, smooth step transitions, and mobile timeline.
 */
export function HowItWorksSection() {
  const { m } = useAppMessages();
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReduced = useReducedMotion();
  const current = HOW_IT_WORKS_STEPS[activeIndex] ?? HOW_IT_WORKS_STEPS[0]!;
  const progressScale = activeIndex / Math.max(1, HOW_IT_WORKS_STEPS.length - 1);

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="scroll-mt-20 border-y border-border/75 bg-surface/55 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-12">
        <SectionStagger className="max-w-2xl space-y-3">
          <EditorialReveal>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
              {m.landing.howItWorks.eyebrow}
            </p>
          </EditorialReveal>
          <HeadlineWordReveal
            key={m.landing.howItWorks.headline}
            as="h2"
            id="how-it-works-heading"
            text={m.landing.howItWorks.headline}
            className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
          />
          <EditorialReveal>
            <p className="text-base leading-relaxed text-muted-foreground">
              {m.landing.howItWorks.body}
            </p>
          </EditorialReveal>
        </SectionStagger>

        {/* Connected animated horizontal milestone rail on desktop */}
        <EditorialReveal standalone delay={0.14} className="hidden lg:block">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute top-5 right-8 left-8 h-px bg-border-interactive/45"
            />
            <motion.div
              aria-hidden="true"
              className="absolute top-5 right-8 left-8 h-0.5 origin-left bg-primary dark:bg-accent"
              initial={false}
              animate={{ scaleX: progressScale }}
              transition={{ duration: prefersReduced ? 0 : 0.45, ease: EDITORIAL_EASE }}
            />
            <ol className="relative grid grid-cols-5 gap-4">
              {HOW_IT_WORKS_STEPS.map((item, idx) => {
                const active = idx === activeIndex;
                const reached = idx <= activeIndex;
                return (
                  <li key={item.step}>
                    <button
                      type="button"
                      aria-current={active ? "step" : undefined}
                      onClick={() => setActiveIndex(idx)}
                      className="group flex w-full flex-col items-start text-left focus:outline-none"
                    >
                      <span
                        className={cn(
                          "relative z-10 flex h-10 w-10 items-center justify-center rounded-full border text-xs font-semibold transition-all duration-300",
                          active
                            ? "scale-105 border-primary bg-primary text-primary-foreground shadow-xs"
                            : reached
                              ? "border-primary/60 bg-elevated text-foreground dark:border-accent/60"
                              : "border-border-interactive bg-background text-foreground group-hover:bg-elevated",
                        )}
                      >
                        {item.step}
                      </span>
                      <span
                        className={cn(
                          "mt-4 text-sm font-semibold transition-colors",
                          active
                            ? "text-foreground"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="mt-1 text-xs text-muted-foreground">{item.outcome}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div
            aria-live="polite"
            className="mt-8 flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-border bg-card p-6 shadow-xs"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={current.step}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                className="max-w-2xl space-y-1.5"
              >
                <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                  Step {current.step} · {current.outcome}
                </p>
                <h3 className="text-xl font-semibold text-foreground">{current.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {current.description}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                disabled={activeIndex === 0}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-border-interactive bg-surface px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-45"
              >
                Previous Step
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => Math.min(HOW_IT_WORKS_STEPS.length - 1, prev + 1))
                }
                disabled={activeIndex === HOW_IT_WORKS_STEPS.length - 1}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next Step
              </button>
            </div>
          </div>
        </EditorialReveal>

        {/* Connected vertical rail on tablet & mobile */}
        <SectionStagger>
          <ol className="relative space-y-6 border-l border-border-interactive/70 pl-6 lg:hidden">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <EditorialReveal key={item.step} as="li" className="relative space-y-1.5">
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 -left-[2.1rem] flex h-6 w-6 items-center justify-center rounded-full border border-border-interactive bg-background text-[10px] font-semibold text-foreground"
                >
                  {item.step}
                </span>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
                  {item.outcome}
                </p>
                <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </EditorialReveal>
            ))}
          </ol>
        </SectionStagger>
      </div>
    </section>
  );
}
