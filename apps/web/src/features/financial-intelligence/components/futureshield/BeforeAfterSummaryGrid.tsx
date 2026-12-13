"use client";

import { StatusBadge } from "@/components/ui/status-badge";
import type { FutureShieldSensitivityRun } from "../../model/financialIntelligenceTypes";
import {
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface BeforeAfterSummaryGridProps {
  run: FutureShieldSensitivityRun;
}

function getAffordabilityBadgeMeta(
  flag: FutureShieldSensitivityRun["premiumAffordabilityFlag"],
): { label: string; tone: "success" | "warning" | "error" } {
  switch (flag) {
    case "sustainable_in_scenario":
      return { label: "Sustainable in Scenario", tone: "success" };
    case "strained_in_scenario":
      return { label: "Strained in Scenario", tone: "warning" };
    case "unaffordable_in_scenario":
    default:
      return { label: "Unaffordable in Scenario", tone: "error" };
  }
}

export function BeforeAfterSummaryGrid({ run }: BeforeAfterSummaryGridProps) {
  const affordabilityMeta = getAffordabilityBadgeMeta(
    run.premiumAffordabilityFlag,
  );

  return (
    <section
      aria-labelledby="futureshield-summary-heading"
      data-testid="futureshield-before-after-grid"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="futureshield-summary-heading"
          className="font-serif text-lg font-semibold text-foreground sm:text-xl"
        >
          Scenario Impact Summary
        </h2>
        <StatusBadge
          tone={affordabilityMeta.tone}
          data-testid="futureshield-affordability-flag"
        >
          {affordabilityMeta.label}
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-border-interactive/55 bg-surface p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Baseline Shortfall
          </p>
          <p
            data-testid="fs-baseline-shortfall"
            className="mt-1.5 font-serif text-xl font-semibold text-foreground"
          >
            {formatInrCompact(run.baselineShortfallInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Before shock stress
          </p>
        </article>

        <article className="rounded-xl border border-primary/35 bg-primary/8 p-4 dark:bg-primary/15">
          <p className="text-[11px] font-semibold text-foreground">
            Stressed Shortfall
          </p>
          <p
            data-testid="fs-stressed-shortfall"
            className="mt-1.5 font-serif text-xl font-semibold text-primary dark:text-accent"
          >
            {formatInrCompact(run.stressedShortfallInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            -{run.input.incomeShockPercent}% income / +
            {run.input.expenseIncreasePercent}% expenses
          </p>
        </article>

        <article className="rounded-xl border border-border-interactive/55 bg-surface p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Monthly Surplus (Before)
          </p>
          <p className="mt-1.5 font-serif text-xl font-semibold text-foreground">
            {formatInrExact(run.monthlySurplusBeforeInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Per month baseline
          </p>
        </article>

        <article className="rounded-xl border border-border-interactive/55 bg-surface p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Monthly Surplus (After Stress)
          </p>
          <p
            data-testid="fs-surplus-after"
            className="mt-1.5 font-serif text-xl font-semibold text-foreground"
          >
            {formatInrExact(run.monthlySurplusAfterInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Proposed cover {formatInrCompact(run.input.proposedCoverInr)}
          </p>
        </article>
      </div>

      {/* Assumptions & Limitations */}
      <div className="mt-4 rounded-xl border border-border-interactive/55 bg-surface/85 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Sensitivity Assumptions & Boundaries
        </h3>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          {run.assumptionsAndLimitations.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

