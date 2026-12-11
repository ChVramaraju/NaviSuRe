"use client";

import { ArrowRight, FileSearch, HelpCircle } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { POLICYLENS_SAMPLE_CLAUSES } from "../content/landingContent";
import { EDITORIAL_EASE } from "../motion/landingMotion";
import { cn } from "@/lib/cn";

function renderHighlightedExcerpt(excerpt: string, highlight: string) {
  const index = excerpt.indexOf(highlight);
  if (index === -1) return excerpt;
  const before = excerpt.slice(0, index);
  const after = excerpt.slice(index + highlight.length);
  return (
    <>
      {before}
      <mark className="rounded-xs border-b border-primary/45 bg-accent/35 px-1 py-0.5 font-medium text-foreground dark:border-accent/60 dark:bg-accent/25">
        {highlight}
      </mark>
      {after}
    </>
  );
}

/**
 * Interactive PolicyLens workbench card.
 * Cohesive NaviSuRe card shell pairing authoritative serif policy excerpt framing
 * with precision plain-language interpretation, conditions, and status clarity.
 */
export function PolicyLensPreview() {
  const [selectedId, setSelectedId] = useState<string>(POLICYLENS_SAMPLE_CLAUSES[0]!.id);
  const prefersReduced = useReducedMotion();
  const clause =
    POLICYLENS_SAMPLE_CLAUSES.find((item) => item.id === selectedId) ??
    POLICYLENS_SAMPLE_CLAUSES[0]!;

  return (
    <div
      data-testid="policylens-workbench"
      className="overflow-hidden rounded-xl border border-border/90 bg-card shadow-[0_14px_38px_-18px_rgba(70,58,57,0.14)] ring-1 ring-white/50 ring-inset dark:shadow-[0_18px_46px_-18px_rgba(0,0,0,0.58)] dark:ring-white/[0.04]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-6 py-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-primary dark:text-accent"
          >
            <FileSearch className="h-4 w-4" />
          </span>
          <div>
            <p className="font-display text-base font-medium tracking-[-0.01em] text-foreground">
              PolicyLens Clause Inspection Preview
            </p>
          </div>
        </div>

        <span className="rounded-full border border-border-interactive/70 bg-surface px-3 py-1 text-[11px] font-medium text-muted-foreground">
          Illustrative Sample Policy Excerpts — Not an Active Insurer Filing
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Inspect illustrative sample policy clauses"
        className="flex flex-wrap gap-1.5 border-b border-border/80 bg-surface/80 px-6 py-3"
      >
        {POLICYLENS_SAMPLE_CLAUSES.map((item) => {
          const active = item.id === clause.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedId(item.id)}
              className={cn(
                "relative rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                active
                  ? "text-primary-foreground"
                  : "border border-border-interactive/70 bg-background text-muted-foreground hover:bg-elevated/60 hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="policylens-tab-pill"
                  transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                  className="absolute inset-0 rounded-lg bg-primary shadow-xs"
                />
              ) : null}
              <span className="relative z-10">{item.tabLabel}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={clause.id}
          role="tabpanel"
          initial={prefersReduced ? false : { opacity: 0.25, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0.25, y: -4 }}
          transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
          className="grid gap-6 p-6 lg:grid-cols-12"
        >
          <div className="flex flex-col justify-between rounded-xl border border-border/85 bg-background/90 p-5 sm:p-6 lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-primary uppercase dark:text-accent">
                  Verbatim Sample Clause
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  {clause.sectionRef}
                </span>
              </div>

              <blockquote className="mt-5 border-l-2 border-primary/55 pl-4 font-display text-[15px] leading-[1.7] text-foreground sm:text-base dark:border-accent/65">
                &ldquo;{renderHighlightedExcerpt(clause.verbatimExcerpt, clause.highlightedPhrase)}
                &rdquo;
              </blockquote>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
              <span>
                Source separation rule: verbatim clause text stays distinct from AI explanation.
              </span>
              <ArrowRight
                className="hidden h-4 w-4 shrink-0 text-primary lg:block dark:text-accent"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-5 rounded-xl border border-border/80 bg-surface p-5 sm:p-6 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                  PolicyLens Interpretation
                </span>
                <StatusBadge tone={clause.verdictTone}>{clause.verdict}</StatusBadge>
              </div>

              <p className="text-sm leading-relaxed font-semibold text-foreground sm:text-[15px]">
                {clause.plainLanguageSummary}
              </p>

              <div className="space-y-2 border-t border-border/60 pt-3">
                <p className="text-xs font-semibold tracking-wide text-foreground uppercase">
                  Conditions &amp; Limitations
                </p>
                <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                  {clause.conditionsAndLimitations.map((note) => (
                    <li key={note} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent"
                      />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-border/85 bg-card p-4 text-xs leading-relaxed">
              <div className="flex items-start gap-2.5">
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold text-foreground">Suggested Question to Ask: </span>
                  <span className="text-muted-foreground">{clause.actionableQuestion}</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
