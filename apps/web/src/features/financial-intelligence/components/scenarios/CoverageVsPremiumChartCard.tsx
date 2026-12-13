"use client";

import { AlertTriangle, Sparkles } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/ui/status-badge";
import type { ScenarioComparisonResult } from "../../model/financialIntelligenceTypes";
import {
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface CoverageVsPremiumChartCardProps {
  comparison: ScenarioComparisonResult;
  activeRunId: string | null;
}

export function CoverageVsPremiumChartCard({
  comparison,
  activeRunId,
}: CoverageVsPremiumChartCardProps) {
  const chartData = comparison.options.map((opt) => ({
    label: `${opt.tenureYears} yrs`,
    coverLakhs: Number((opt.proposedCoverInr / 100_000).toFixed(1)),
    residualGapLakhs: Number((opt.residualGapInr / 100_000).toFixed(1)),
  }));

  const budgetDisplay =
    comparison.statedBudgetStatus === "known" &&
    comparison.statedBudgetInr !== null
      ? `${formatInrExact(comparison.statedBudgetInr)}/yr`
      : comparison.statedBudgetStatus === "zero"
        ? "₹0/yr (Explicitly Zero)"
        : "Not Provided / Unknown";

  const showBaselineNotice =
    activeRunId && activeRunId !== comparison.baselineRunId;

  return (
    <section
      aria-labelledby="coverage-vs-premium-heading"
      data-testid="coverage-vs-premium-chart-card"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      {/* Caveat Banner & Attribution */}
      <div
        data-testid="scenario-caveat-banner"
        className="mb-5 rounded-xl border border-accent/45 bg-elevated/80 p-4 text-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-accent/55 bg-accent/20 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
            <Sparkles className="h-3 w-3 text-primary dark:text-accent" aria-hidden="true" />
            {comparison.syntheticLabel ?? "Deterministic Scenario Output"}
          </span>
          <StatusBadge tone="neutral">
            Baseline {comparison.baselineRunId}
          </StatusBadge>
          <StatusBadge tone="neutral">
            Stated Budget: {budgetDisplay}
          </StatusBadge>
        </div>
        <p className="mt-2 font-medium leading-relaxed text-foreground">
          {comparison.caveatBanner}
        </p>
        {showBaselineNotice ? (
          <p className="mt-1 text-muted-foreground">
            Note: In Local Preview mock mode, scenario options align to static baseline run{" "}
            <code className="font-mono">{comparison.baselineRunId}</code> (while active Needs view shows{" "}
            <code className="font-mono">{activeRunId}</code>).
          </p>
        ) : null}
      </div>

      {/* Unavailable Tenures Notice */}
      {comparison.unavailableTenures.length > 0 ? (
        <div
          role="status"
          data-testid="unavailable-tenures-notice"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 text-xs text-foreground"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">
              Some Selected Tenures Have No Precomputed Fixture Data
            </p>
            {comparison.unavailableTenures.map((u) => (
              <p key={u.tenureYears} className="text-muted-foreground">
                <strong>{u.tenureYears} yrs:</strong> {u.reason}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="coverage-vs-premium-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Coverage vs. Residual Gap Across Tenures
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Evaluating trade-offs between cover adequacy (INR Lakhs) and indicative annual premium bands.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <ul
            aria-label="Chart legend"
            data-testid="scenarios-chart-legend"
            className="flex flex-wrap items-center gap-3 font-medium text-foreground"
          >
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--nsr-primary)]"
              />
              <span>Proposed Cover</span>
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--nsr-accent)]"
              />
              <span>Residual Gap</span>
            </li>
          </ul>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>
            {comparison.options.length} tenure option(s) shown · Top cover{" "}
            {comparison.options[0]
              ? formatInrCompact(comparison.options[0].proposedCoverInr)
              : "—"}
          </span>
        </div>
      </div>

      <div
        role="region"
        className="h-64 w-full rounded-xl border border-border-interactive/45 bg-surface/85 p-3"
        aria-label="Grouped chart of proposed cover and residual protection gap across policy tenures"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--nsr-border-subtle)" />
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--nsr-text-muted)", fontSize: 12 }}
            />
            <YAxis
              tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
              tickFormatter={(v: number) => `₹${v}L`}
            />
            <Tooltip
              formatter={(value, name) => [
                `₹${Number(value ?? 0)} Lakhs`,
                name === "coverLakhs" ? "Proposed Cover" : "Residual Gap",
              ]}
              contentStyle={{
                backgroundColor: "var(--nsr-surface-card)",
                borderColor: "var(--nsr-border-interactive)",
                borderRadius: "12px",
                color: "var(--nsr-text-primary)",
                fontSize: "12px",
              }}
            />
            <Bar
              dataKey="coverLakhs"
              name="coverLakhs"
              fill="var(--nsr-primary)"
              radius={[6, 6, 0, 0]}
            />
            <Bar
              dataKey="residualGapLakhs"
              name="residualGapLakhs"
              fill="var(--nsr-accent)"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
