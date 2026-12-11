"use client";

import { ArrowRight, Users } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import {
  EDITORIAL_EASE,
  EditorialReveal,
  HeadlineWordReveal,
  SectionStagger,
} from "../motion/landingMotion";
import { cn } from "@/lib/cn";

const ADVISOR_CONVERSATION_TOPICS = [
  {
    id: "gap",
    label: "Review Your Protection Gap",
    prompt:
      "Walk through why your Needs Approach and HLV estimates differ and check whether liquid savings were handled conservatively.",
  },
  {
    id: "clauses",
    label: "Discuss Policy Exclusions",
    prompt:
      "Bring highlighted PolicyLens clauses, waiting periods, or 'Unknown' flags directly into a structured discussion.",
  },
  {
    id: "affordability",
    label: "Align Policy Budget Comfortably",
    prompt:
      "Compare tenure and premium ranges alongside your household cashflow without sales urgency.",
  },
] as const;

/**
 * Section 8 — Advisor Connection: Human guidance paired with animated topic
 * switching over translucent warm surface preserving ambient continuity.
 */
export function AdvisorConnectionSection() {
  const [topicId, setTopicId] = useState<string>(ADVISOR_CONVERSATION_TOPICS[0]!.id);
  const prefersReduced = useReducedMotion();
  const topic =
    ADVISOR_CONVERSATION_TOPICS.find((item) => item.id === topicId) ??
    ADVISOR_CONVERSATION_TOPICS[0]!;

  return (
    <section
      id="advisor-connect"
      aria-labelledby="advisor-connect-heading"
      className="scroll-mt-20 border-t border-border/75 bg-surface/55 px-4 py-20 sm:px-6 lg:py-28"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <SectionStagger className="space-y-5 lg:col-span-6">
          <EditorialReveal>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
              Human Advisory Support
            </p>
          </EditorialReveal>
          <HeadlineWordReveal
            as="h2"
            id="advisor-connect-heading"
            text="Digital clarity paired with human conversation whenever you want it."
            className="font-display text-[1.75rem] font-medium tracking-[-0.02em] text-foreground sm:text-4xl lg:leading-[1.14]"
          />
          <EditorialReveal>
            <p className="text-base leading-relaxed text-muted-foreground">
              Intelligent tools organize numbers and clauses, while important family decisions
              often benefit from talking things through with a human advisor. When you choose to
              share context, your advisor conversation begins organized — not from scratch.
            </p>
          </EditorialReveal>

          <EditorialReveal>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/register?intent=advisor"
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                Connect With an Advisor
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border-interactive bg-background px-5 text-sm font-medium text-foreground transition-colors hover:bg-elevated"
              >
                Sign In to Workspace
              </Link>
            </div>
          </EditorialReveal>

          <EditorialReveal>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Advisor directory filtering and confirmed slot booking unlock inside the
              authenticated advisor workflow (Stage F6); create an account to establish your profile
              first.
            </p>
          </EditorialReveal>
        </SectionStagger>

        <EditorialReveal standalone delay={0.14} className="lg:col-span-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-md">
            <div className="flex items-center gap-2.5 border-b border-border pb-4">
              <Users className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">
                Preview What You Can Discuss With an Advisor
              </p>
            </div>

            <div
              role="group"
              aria-label="Select advisor discussion topic"
              className="mt-4 flex flex-wrap gap-2"
            >
              {ADVISOR_CONVERSATION_TOPICS.map((item) => {
                const active = item.id === topic.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTopicId(item.id)}
                    className={cn(
                      "relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "text-primary-foreground"
                        : "border border-border-interactive bg-surface text-foreground hover:bg-elevated",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="advisor-topic-pill"
                        transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                        className="absolute inset-0 rounded-lg bg-primary"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-border bg-background p-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={topic.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                >
                  <p className="text-xs font-semibold text-primary dark:text-accent">
                    {topic.label}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-foreground">{topic.prompt}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </EditorialReveal>
      </div>
    </section>
  );
}
