"use client";

import { AlertTriangle, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { FutureShieldSensitivityRun } from "../../model/financialIntelligenceTypes";
import { formatDateTimeDisplay } from "../../utils/formatFinancialDisplay";

interface HypotheticalAnalysisDisclaimerProps {
  run: FutureShieldSensitivityRun | null;
}

export function HypotheticalAnalysisDisclaimer({
  run,
}: HypotheticalAnalysisDisclaimerProps) {
  return (
    <section
      aria-label="Hypothetical sensitivity disclaimers"
      data-testid="futureshield-hypothetical-disclaimer"
      className="rounded-2xl border border-accent/55 bg-elevated/85 p-4 text-xs shadow-xs sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/20 text-foreground">
            <AlertTriangle className="h-4.5 w-4.5 text-primary dark:text-accent" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="warning">
                Hypothetical Sensitivity Analysis Only
              </StatusBadge>
              <StatusBadge tone="neutral">Not a Guaranteed Forecast</StatusBadge>
              {run?.syntheticLabel ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-accent/55 bg-accent/20 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                  <Sparkles className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
                  {run.syntheticLabel}
                </span>
              ) : null}
            </div>
            <p className="leading-relaxed text-foreground">
              FutureShield illustrates how hypothetical income dips and living-expense shocks affect protection shortfalls and premium sustainability. It never promises crisis-proof affordability or predicts future inflation or employment.
            </p>
          </div>
        </div>

        {run ? (
          <div className="shrink-0 text-left sm:text-right">
            <p className="text-[11px] text-muted-foreground">
              Engine {run.engineVersion}
            </p>
            <p className="text-xs font-semibold text-foreground">
              {formatDateTimeDisplay(run.computedAt)}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

