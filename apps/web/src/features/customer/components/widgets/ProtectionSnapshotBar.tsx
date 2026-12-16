"use client";

import {
  ArrowRight,
  BarChart3,
  Coins,
  ShieldCheck,
  Target,
} from "lucide-react";
import Link from "next/link";
import type { FinancialCalculationRun } from "@navisure/shared-types";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAppMessages } from "@/i18n/useAppMessages";

function formatInrCompact(amountInr: number): string {
  const crores = amountInr / 10_000_000;
  return `₹${crores.toFixed(2)} Cr`;
}

function formatInrExact(amountInr: number): string {
  return `₹${amountInr.toLocaleString("en-IN")}`;
}

export interface ProtectionSnapshotBarProps {
  latestRun: FinancialCalculationRun | null;
  serviceMode?: "mock" | "live";
  onViewFullAnalysis?: () => void;
}

export function ProtectionSnapshotBar({
  latestRun,
  serviceMode = "mock",
}: ProtectionSnapshotBarProps) {
  const { m } = useAppMessages();

  return (
    <section
      id="protection-snapshot"
      aria-labelledby="protection-snapshot-heading"
      data-testid="widget-hlv-protection-gap"
      className="rounded-2xl border border-border-interactive/60 bg-card/95 p-4 shadow-xs sm:px-5 sm:py-4"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Title + Metrics */}
        <div className="space-y-3 xl:flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-elevated text-primary dark:text-accent">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2
              id="protection-snapshot-heading"
              className="text-sm font-semibold text-foreground"
            >
              {m.dashboard.snapshot.title}
            </h2>
            {latestRun ? (
              latestRun.provenance.dataOrigin === "live_verified" ? (
                <StatusBadge tone="success">Live Calculation</StatusBadge>
              ) : (
                <StatusBadge tone="warning">{m.dashboard.snapshot.syntheticBadge}</StatusBadge>
              )
            ) : serviceMode === "live" ? (
              <StatusBadge tone="neutral">No Calculation Run Yet</StatusBadge>
            ) : (
              <StatusBadge tone="warning">{m.dashboard.snapshot.syntheticBadge}</StatusBadge>
            )}
            {latestRun ? (
              <span className="text-[11px] text-muted-foreground">
                Engine {latestRun.provenance.engineVersion}
              </span>
            ) : null}
          </div>

          {!latestRun ? (
            <p className="text-xs text-muted-foreground">
              No calculation snapshot available. Complete guided onboarding to prepare inputs for the
              deterministic financial engine.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* HLV */}
              <div className="flex items-center gap-3 rounded-xl border border-border/75 bg-surface/85 px-3.5 py-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-primary dark:text-accent">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] text-muted-foreground">{m.dashboard.snapshot.hlvCover}</p>
                  <p className="font-display text-xl font-semibold text-foreground">
                    {formatInrCompact(latestRun.hlvRecommendedCoverInr)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatInrExact(latestRun.hlvRecommendedCoverInr)}
                  </p>
                </div>
              </div>

              {/* Needs Approach */}
              <div className="flex items-center gap-3 rounded-xl border border-border/75 bg-surface/85 px-3.5 py-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-primary dark:text-accent">
                  <Target className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] text-muted-foreground">{m.dashboard.snapshot.needsCover}</p>
                  <p className="font-display text-xl font-semibold text-foreground">
                    {formatInrCompact(latestRun.needsApproachCoverInr)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatInrExact(latestRun.needsApproachCoverInr)}
                  </p>
                </div>
              </div>

              {/* Estimated Protection Gap Highlight */}
              <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-[#F6E9E5]/85 px-3.5 py-2.5 dark:border-primary/40 dark:bg-[#352228]">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card text-primary dark:text-accent">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-foreground/85">
                    {m.dashboard.snapshot.gap}
                  </p>
                  <p className="font-display text-xl font-semibold text-primary dark:text-accent">
                    {formatInrCompact(latestRun.protectionGapInr)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatInrExact(latestRun.protectionGapInr)} · life ≠ health/job-loss
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Breakdown Action */}
        <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-border pt-3 xl:flex-col xl:items-end xl:justify-center xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
          <p className="text-[11px] text-muted-foreground">
            Want to see the detailed breakdown?
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link
              href="/needs-analysis/scenarios"
              data-testid="snapshot-compare-scenarios-link"
              className="inline-flex h-10 items-center rounded-full border border-border-interactive/80 bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
            >
              {m.dashboard.snapshot.compareScenarios}
            </Link>
            <Link
              href="/needs-analysis"
              data-testid="view-full-analysis-btn"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border-interactive bg-surface px-4 text-xs font-semibold text-foreground transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
            >
              <span>{m.dashboard.snapshot.viewFullAnalysis}</span>
              <ArrowRight className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
