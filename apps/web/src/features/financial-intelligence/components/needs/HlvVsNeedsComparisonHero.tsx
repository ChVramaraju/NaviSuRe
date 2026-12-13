"use client";

import {
  AlertTriangle,
  Info,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { FinancialCalculationDisplayRun } from "../../model/financialIntelligenceTypes";
import {
  formatDateTimeDisplay,
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface HlvVsNeedsComparisonHeroProps {
  run: FinancialCalculationDisplayRun;
  staleRunReason: string | null;
}

export function HlvVsNeedsComparisonHero({
  run,
  staleRunReason,
}: HlvVsNeedsComparisonHeroProps) {
  const affordabilityLabel =
    run.affordabilityStatus === "within_budget"
      ? "Within Stated Budget"
      : run.affordabilityStatus === "stretched"
        ? "Stretched Against Budget"
        : "Exceeds Stated Budget";

  return (
    <section
      aria-labelledby="hlv-needs-comparison-heading"
      data-testid="hlv-vs-needs-hero"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      {/* Attribution & Provenance Disclosure Banner */}
      <div
        data-testid="needs-run-attribution-banner"
        className="mb-5 flex flex-col gap-3 rounded-xl border border-accent/40 bg-elevated/80 p-4 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-foreground">
            {run.isAuthoritativeLiveResult ? (
              <ShieldCheck className="h-4.5 w-4.5 text-primary dark:text-accent" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4.5 w-4.5 text-primary dark:text-accent" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center rounded-full border border-accent/55 bg-accent/20 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-foreground"
                data-testid="needs-synthetic-demo-badge"
              >
                {run.syntheticLabel ?? "Verified Deterministic Engine"}
              </span>
              <StatusBadge tone="neutral">
                Profile {run.profileSnapshotId}
              </StatusBadge>
              <StatusBadge tone="neutral">
                Engine {run.provenance.engineVersion}
              </StatusBadge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {run.isAuthoritativeLiveResult
                ? "Verified output computed by the deterministic Python engine."
                : "Precomputed static synthetic demonstration fixture for Aarav Sharma (syn-profile-001) in Local Preview. Amounts are not personally computed from custom edits until live Python engine runs are connected."}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-left sm:text-right">
          <p className="text-[11px] font-medium text-muted-foreground">
            Snapshot computed
          </p>
          <p className="text-xs font-semibold text-foreground">
            {formatDateTimeDisplay(run.provenance.computedAt)}
          </p>
        </div>
      </div>

      {/* Customer Session Notices when draft differs from static fixture */}
      {run.customerSessionNotices && run.customerSessionNotices.length > 0 ? (
        <div
          role="status"
          data-testid="needs-session-notices"
          className="mb-5 rounded-xl border border-border-interactive/60 bg-surface/90 p-3.5 text-xs text-foreground"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
            <ul className="space-y-1">
              {run.customerSessionNotices.map((notice) => (
                <li key={notice} className="leading-relaxed">
                  {notice}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Stale Run Notice after input/assumption changes */}
      {staleRunReason ? (
        <div
          role="status"
          data-testid="needs-stale-run-banner"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 text-xs text-foreground"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <p className="leading-relaxed">{staleRunReason}</p>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="hlv-needs-comparison-heading"
            className="font-serif text-xl font-semibold text-foreground sm:text-2xl"
          >
            Human Life Value vs. Needs Approach
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Comparing income-replacement ceiling (HLV) with family obligation sizing (Needs Approach).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="neutral">
            Tenure: {run.recommendedTenureYears} yrs
          </StatusBadge>
          <StatusBadge
            tone={
              run.affordabilityStatus === "within_budget" ? "success" : "warning"
            }
          >
            {affordabilityLabel}
          </StatusBadge>
        </div>
      </div>

      {/* Three Primary Protection KPI Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-xl border border-border-interactive/60 bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              HLV Cover (Income Replacement)
            </span>
            <TrendingUp className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
          </div>
          <p
            data-testid="needs-hlv-value"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {formatInrCompact(run.hlvRecommendedCoverInr)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatInrExact(run.hlvRecommendedCoverInr)} · Earning-years capitalization
          </p>
        </article>

        <article className="rounded-xl border border-border-interactive/60 bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Needs Approach Cover (Net Target)
            </span>
            <Target className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
          </div>
          <p
            data-testid="needs-approach-value"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {formatInrCompact(run.needsApproachCoverInr)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatInrExact(run.needsApproachCoverInr)} · Obligations minus eligible liquid offsets
          </p>
        </article>

        <article className="rounded-xl border border-primary/35 bg-primary/8 p-4 dark:bg-primary/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Estimated Protection Gap
            </span>
            <ShieldCheck className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
          </div>
          <p
            data-testid="needs-gap-value"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-primary dark:text-accent sm:text-3xl"
          >
            {formatInrCompact(run.protectionGapInr)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatInrExact(run.protectionGapInr)} · After existing cover offset (
            {formatInrCompact(run.itemizedBreakdown.existingLifeCoverOffsetInr)})
          </p>
        </article>
      </div>
    </section>
  );
}
