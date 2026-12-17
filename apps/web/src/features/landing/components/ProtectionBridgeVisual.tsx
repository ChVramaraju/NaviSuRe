"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { formatLakhs, HERO_HOUSEHOLD_PRESETS } from "../content/landingContent";
import { AnimatedValue, EDITORIAL_EASE } from "../motion/landingMotion";
import { cn } from "@/lib/cn";

/**
 * Interactive Hero centerpiece — Protection Clarity Model.
 * Unified NaviSuRe card architecture with segmented household controls,
 * refined tabular financial typography, proportional bars, and smooth transitions.
 */
export function ProtectionBridgeVisual() {
  const [selectedId, setSelectedId] = useState<string>(HERO_HOUSEHOLD_PRESETS[0]!.id);
  const prefersReduced = useReducedMotion();
  const preset =
    HERO_HOUSEHOLD_PRESETS.find((item) => item.id === selectedId) ?? HERO_HOUSEHOLD_PRESETS[0]!;

  const gapLakhs = Math.max(0, preset.estimatedNeedLakhs - preset.existingCoverLakhs);
  const existingPct = Math.round((preset.existingCoverLakhs / preset.estimatedNeedLakhs) * 100);
  const gapPct = Math.max(0, 100 - existingPct);

  return (
    <motion.div
      data-testid="hero-protection-bridge"
      initial={prefersReduced ? false : { y: 14, scale: 0.99 }}
      animate={{ y: 0, scale: 1 }}
      transition={{ duration: 0.56, delay: 0.1, ease: EDITORIAL_EASE }}
      className="rounded-xl border border-border/90 bg-card p-6 shadow-[0_14px_38px_-18px_rgba(70,58,57,0.14)] ring-1 ring-white/50 ring-inset sm:p-7 dark:shadow-[0_18px_46px_-18px_rgba(0,0,0,0.58)] dark:ring-white/[0.04]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/80 pb-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
            Protection Clarity Model
          </p>
          <h2 className="mt-1 font-display text-xl font-medium tracking-[-0.015em] text-foreground">
            Illustrative Household Bridge
          </h2>
        </div>
        <span className="inline-flex items-center rounded-full border border-border-interactive/70 bg-surface px-3 py-1 text-[11px] font-medium tracking-wide text-muted-foreground">
          Illustrative Sample
        </span>
      </div>

      <div
        role="group"
        aria-label="Select illustrative household profile"
        className="mt-4 inline-flex w-full flex-wrap gap-1 rounded-xl border border-border bg-surface p-1 sm:w-auto"
      >
        {HERO_HOUSEHOLD_PRESETS.map((item) => {
          const active = item.id === preset.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedId(item.id)}
              className={cn(
                "relative flex-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial",
                active
                  ? "text-primary-foreground"
                  : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="hero-preset-pill"
                  transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
                  className="absolute inset-0 rounded-lg bg-primary shadow-xs"
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-muted-foreground">{preset.stageSummary}</p>

      <div className="mt-5 space-y-3.5">
        {preset.obligationsBreakdown.map((item, idx) => {
          const widthPct = Math.round((item.amountLakhs / preset.estimatedNeedLakhs) * 100);
          return (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="font-medium text-foreground">{item.label}</span>
                <AnimatedValue
                  value={item.amountLakhs}
                  format={formatLakhs}
                  className="font-semibold tracking-tight text-foreground"
                />
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-elevated/85 ring-1 ring-border/50 ring-inset">
                <motion.div
                  className="h-full origin-left rounded-full bg-secondary"
                  initial={prefersReduced ? false : { width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{
                    duration: 0.52,
                    delay: prefersReduced ? 0 : 0.06 * idx,
                    ease: EDITORIAL_EASE,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 rounded-xl border border-border/85 bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Estimated Requirement ({preset.dependentsCount} dependents ·{" "}
            {formatLakhs(preset.annualIncomeLakhs)}/yr)
          </span>
          <AnimatedValue
            value={preset.estimatedNeedLakhs}
            format={formatLakhs}
            className="text-lg font-semibold tracking-tight text-foreground"
          />
        </div>

        <div
          className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-elevated ring-1 ring-border/50 ring-inset"
          aria-label={`Existing cover ${existingPct}% vs protection gap ${gapPct}%`}
        >
          <motion.div
            className="h-full border-r-2 border-surface bg-secondary"
            initial={false}
            animate={{ width: `${existingPct}%` }}
            transition={{ duration: 0.52, ease: EDITORIAL_EASE }}
            title={`Existing cover ${formatLakhs(preset.existingCoverLakhs)}`}
          />
          <motion.div
            className="h-full bg-primary"
            initial={false}
            animate={{ width: `${gapPct}%` }}
            transition={{ duration: 0.52, ease: EDITORIAL_EASE }}
            title={`Estimated gap ${formatLakhs(gapLakhs)}`}
          />
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-border bg-background/85 px-3.5 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-secondary" aria-hidden="true" />
              Existing Cover
            </span>
            <AnimatedValue
              value={preset.existingCoverLakhs}
              format={formatLakhs}
              className="mt-1 block text-sm font-semibold tracking-tight text-foreground"
            />
          </div>
          <div className="rounded-lg border border-primary/35 bg-elevated/45 px-3.5 py-2.5 dark:border-accent/40 dark:bg-elevated/55">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
              Estimated Protection Gap
            </span>
            <AnimatedValue
              value={gapLakhs}
              format={formatLakhs}
              className="mt-1 block text-sm font-semibold tracking-tight text-primary dark:text-accent"
            />
          </div>
        </div>
      </div>

      <p className="mt-4 border-t border-border/70 pt-3 text-[11px] leading-relaxed text-muted-foreground">
        Estimates vary with liquid reserves, inflation horizon, and complete discovery inputs.
      </p>
    </motion.div>
  );
}
