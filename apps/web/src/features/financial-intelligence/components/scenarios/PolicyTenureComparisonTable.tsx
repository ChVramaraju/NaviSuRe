"use client";

import { StatusBadge } from "@/components/ui/status-badge";
import type { ScenarioOptionItem } from "../../model/financialIntelligenceTypes";
import {
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface PolicyTenureComparisonTableProps {
  options: ScenarioOptionItem[];
}

function getAffordabilityBadge(
  status: ScenarioOptionItem["affordabilityStatus"],
): { label: string; tone: "success" | "warning" | "neutral" } {
  switch (status) {
    case "within_budget":
      return { label: "Within Budget", tone: "success" };
    case "stretched":
      return { label: "Stretched", tone: "warning" };
    case "exceeds_budget":
      return { label: "Exceeds Budget", tone: "warning" };
    case "budget_not_provided":
    default:
      return { label: "Budget Not Provided", tone: "neutral" };
  }
}

export function PolicyTenureComparisonTable({
  options,
}: PolicyTenureComparisonTableProps) {
  return (
    <section
      aria-labelledby="tenure-comparison-heading"
      data-testid="policy-tenure-comparison-table"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <h2
        id="tenure-comparison-heading"
        className="font-serif text-lg font-semibold text-foreground sm:text-xl"
      >
        Side-by-Side Tenure Matrix
      </h2>
      <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
        Indicative premium bands reflect deterministic scenario estimates, never binding insurer quotes.
      </p>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border-interactive/55 bg-surface/90">
        <table className="w-full min-w-[660px] border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-border-interactive/55 bg-elevated/60 text-[11px] uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-semibold">
                Scenario & Tenure
              </th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">
                Proposed Cover
              </th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">
                Indicative Annual Band
              </th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">
                Residual Gap
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Affordability
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Tradeoff & Delta
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {options.map((opt) => {
              const badge = getAffordabilityBadge(opt.affordabilityStatus);
              return (
                <tr key={opt.optionId} className="hover:bg-elevated/40">
                  <th scope="row" className="px-4 py-3 font-medium text-foreground">
                    <span className="block font-semibold">{opt.label}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {opt.tenureYears} yrs · {opt.assumptionProfile}
                    </span>
                  </th>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                    <span>{formatInrCompact(opt.proposedCoverInr)}</span>
                    <span className="block text-[11px] font-normal text-muted-foreground">
                      {formatInrExact(opt.proposedCoverInr)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-foreground">
                    <span className="font-semibold">
                      {formatInrExact(opt.indicativeAnnualPremiumMinInr)} –{" "}
                      {formatInrExact(opt.indicativeAnnualPremiumMaxInr)}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      per year (indicative)
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                    {opt.residualGapInr === 0
                      ? "₹0"
                      : formatInrCompact(opt.residualGapInr)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                    <span className="block font-medium text-foreground">
                      {opt.deltaFromBaselineSummary}
                    </span>
                    <span className="mt-0.5 block">{opt.tradeoffNote}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
