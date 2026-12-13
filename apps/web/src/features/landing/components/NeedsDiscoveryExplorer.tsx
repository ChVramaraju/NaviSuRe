"use client";

import { Check, Info } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { DISCOVERY_FACTORS, formatLakhs } from "../content/landingContent";
import { AnimatedValue, EDITORIAL_EASE } from "../motion/landingMotion";
import { cn } from "@/lib/cn";

type CalculationLens = "needs" | "hlv";

/**
 * Interactive Discovery-to-Needs Breakdown card.
 * Matches unified NaviSuRe card design language while preserving an analytical
 * financial ledger feel across Light and Dark modes.
 */
export function NeedsDiscoveryExplorer() {
  const [lens, setLens] = useState<CalculationLens>("needs");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    DISCOVERY_FACTORS.filter((f) => f.defaultIncluded).map((f) => f.id),
  );
  const [includeLiquidSavingsOffset, setIncludeLiquidSavingsOffset] = useState(true);
  const prefersReduced = useReducedMotion();

  const toggleFactor = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  const grossRequirement = DISCOVERY_FACTORS.reduce((sum, factor) => {
    if (!selectedIds.includes(factor.id)) return sum;
    return sum + (lens === "hlv" ? factor.hlvImpactLakhs : factor.needsImpactLakhs);
  }, 0);

  const liquidSavingsLakhs = includeLiquidSavingsOffset ? 22 : 0;
  const existingCoverLakhs = 45;
  const netEstimatedGap = Math.max(0, grossRequirement - liquidSavingsLakhs - existingCoverLakhs);

  const safeGross = Math.max(1, grossRequirement);
  const liquidPct = Math.round((liquidSavingsLakhs / safeGross) * 100);
  const existingPct = Math.round((existingCoverLakhs / safeGross) * 100);
  const gapPct = Math.max(0, 100 - liquidPct - existingPct);

  return (
    <div
      data-testid="needs-discovery-explorer"
      className="rounded-xl border border-border/90 bg-card p-6 shadow-[0_14px_38px_-18px_rgba(70,58,57,0.14)] ring-1 ring-white/50 ring-inset sm:p-7 dark:shadow-[0_18px_46px_-18px_rgba(0,0,0,0.58)] dark:ring-white/[0.04]"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/80 pb-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase dark:text-accent">
            Discovery-to-Needs Breakdown
          </p>
          <p className="mt-1 font-display text-lg font-medium tracking-[-0.015em] text-foreground">
            Toggle Household Responsibilities &amp; Valuation Method
          </p>
        </div>

        <div
          role="group"
          aria-label="Protection calculation methodology"
          className="inline-flex rounded-xl border border-border bg-surface p-1"
        >
          {(
            [
              { id: "needs", label: "Needs Approach" },
              { id: "hlv", label: "Human Life Value" },
            ] as const
          ).map((tab) => {
            const active = lens === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLens(tab.id)}
                className={cn(
                  "relative rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                  active
                    ? "text-primary-foreground"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="discovery-method-pill"
                    transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                    className="absolute inset-0 rounded-lg bg-primary shadow-xs"
                  />
                ) : null}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between space-y-2.5 lg:col-span-7">
          <div className="space-y-2.5">
            {DISCOVERY_FACTORS.map((factor) => {
              const checked = selectedIds.includes(factor.id);
              const impact = lens === "hlv" ? factor.hlvImpactLakhs : factor.needsImpactLakhs;
              return (
                <button
                  key={factor.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleFactor(factor.id)}
                  className={cn(
                    "group flex w-full items-start gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-all",
                    checked
                      ? "border-primary/45 bg-surface shadow-xs dark:border-accent/45"
                      : "border-border/80 bg-background/55 hover:border-border-interactive hover:bg-elevated/35",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                      checked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive bg-surface group-hover:border-foreground/60",
                    )}
                  >
                    {checked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">{factor.label}</span>
                      <AnimatedValue
                        value={impact}
                        format={(v) => `+${formatLakhs(v)}`}
                        className={cn(
                          "shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tracking-tight",
                          checked
                            ? "bg-elevated/80 text-primary dark:bg-elevated dark:text-accent"
                            : "text-muted-foreground",
                        )}
                      />
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                      {factor.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <label className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-border/85 bg-elevated/35 px-4 py-3.5 text-xs transition-colors hover:bg-elevated/55">
            <input
              type="checkbox"
              checked={includeLiquidSavingsOffset}
              onChange={(event) => setIncludeLiquidSavingsOffset(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#713B4A] dark:accent-[#D8B991]"
            />
            <span className="leading-relaxed text-foreground">
              Offset with liquid savings only (<strong className="tabular-nums">₹22 L</strong>) —
              illiquid home equity stays excluded so families are never assumed to sell their home
              immediately.
            </span>
          </label>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-border/85 bg-surface p-5 sm:p-6 lg:col-span-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Illustrative Output ({lens === "hlv" ? "HLV" : "Needs"})
              </span>
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Sample Calculation
              </span>
            </div>

            <div className="space-y-2.5">
              <div
                className="flex h-2.5 overflow-hidden rounded-full bg-elevated ring-1 ring-border/50 ring-inset"
                aria-label="Visual allocation of reserves, existing cover, and net protection gap"
              >
                <motion.div
                  className="h-full bg-accent"
                  animate={{ width: `${liquidPct}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.45, ease: EDITORIAL_EASE }}
                  title={`Liquid reserves ${formatLakhs(liquidSavingsLakhs)}`}
                />
                <motion.div
                  className="h-full bg-secondary"
                  animate={{ width: `${existingPct}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.45, ease: EDITORIAL_EASE }}
                  title={`Existing cover ${formatLakhs(existingCoverLakhs)}`}
                />
                <motion.div
                  className="h-full bg-primary"
                  animate={{ width: `${gapPct}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.45, ease: EDITORIAL_EASE }}
                  title={`Estimated gap ${formatLakhs(netEstimatedGap)}`}
                />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  Liquid Reserves
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-secondary" aria-hidden="true" />
                  Existing Cover
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                  Additional Gap
                </span>
              </div>
            </div>

            <dl className="divide-y divide-border/70 border-y border-border/80 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-xs text-muted-foreground sm:text-sm">Gross Responsibilities</dt>
                <dd className="font-semibold tracking-tight text-foreground">
                  <AnimatedValue value={grossRequirement} format={formatLakhs} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-xs text-muted-foreground sm:text-sm">
                  Eligible Liquid Reserves
                </dt>
                <dd className="font-medium tracking-tight text-foreground">
                  − <AnimatedValue value={liquidSavingsLakhs} format={formatLakhs} />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-xs text-muted-foreground sm:text-sm">Existing Active Cover</dt>
                <dd className="font-medium tracking-tight text-foreground">
                  − {formatLakhs(existingCoverLakhs)}
                </dd>
              </div>
            </dl>

            <div className="rounded-xl border border-primary/25 bg-card px-4 py-3.5 dark:border-accent/25">
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                Estimated Additional Cover Gap
              </p>
              <AnimatedValue
                value={netEstimatedGap}
                format={formatLakhs}
                className="mt-1 block font-display text-3xl font-medium tracking-[-0.02em] text-primary dark:text-accent"
              />
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-border/80 bg-background/85 p-3.5 text-[11px] leading-relaxed text-muted-foreground">
            <Info
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent"
              aria-hidden="true"
            />
            <span>
              Illustrative sample values only. Signed-in analysis runs inside NaviSuRe&apos;s
              deterministic backend engine without double-counting assets or liabilities.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
