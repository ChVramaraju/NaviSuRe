"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FutureShieldSensitivityRun } from "../../model/financialIntelligenceTypes";
import {
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface ShortfallComparisonChartCardProps {
  run: FutureShieldSensitivityRun;
}

export function ShortfallComparisonChartCard({
  run,
}: ShortfallComparisonChartCardProps) {
  const shortfallData = [
    {
      label: "Baseline",
      lakhs: Number((run.baselineShortfallInr / 100_000).toFixed(1)),
    },
    {
      label: "Stressed",
      lakhs: Number((run.stressedShortfallInr / 100_000).toFixed(1)),
    },
  ];

  const surplusData = [
    {
      label: "Before",
      thousands: Number((run.monthlySurplusBeforeInr / 1000).toFixed(1)),
    },
    {
      label: "After Stress",
      thousands: Number((run.monthlySurplusAfterInr / 1000).toFixed(1)),
    },
  ];

  return (
    <section
      aria-labelledby="futureshield-charts-heading"
      data-testid="futureshield-comparison-charts"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4">
        <h2
          id="futureshield-charts-heading"
          className="font-serif text-lg font-semibold text-foreground sm:text-xl"
        >
          Before vs. After Sensitivity Visualization
        </h2>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          Comparing cover shortfall (INR Lakhs) and monthly household cashflow surplus (INR Thousands) under the selected stress shock.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div
          role="region"
          className="h-56 w-full rounded-xl border border-border-interactive/45 bg-surface/85 p-3"
          aria-label="Baseline vs Stressed protection shortfall chart in INR Lakhs"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={shortfallData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--nsr-border-subtle)" />
              <XAxis
                dataKey="label"
                interval={0}
                tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
              />
              <YAxis
                tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
                tickFormatter={(v: number) => `₹${v}L`}
              />
              <Tooltip
                formatter={(value) => [`₹${Number(value ?? 0)} Lakhs`, "Shortfall"]}
                contentStyle={{
                  backgroundColor: "var(--nsr-surface-card)",
                  borderColor: "var(--nsr-border-interactive)",
                  borderRadius: "12px",
                  color: "var(--nsr-text-primary)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="lakhs" fill="var(--nsr-primary)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div
          role="region"
          className="h-56 w-full rounded-xl border border-border-interactive/45 bg-surface/85 p-3"
          aria-label="Monthly surplus before vs after stress shock in INR Thousands"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={surplusData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--nsr-border-subtle)" />
              <XAxis
                dataKey="label"
                interval={0}
                tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
              />
              <YAxis
                tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
                tickFormatter={(v: number) => `₹${v}k`}
              />
              <Tooltip
                formatter={(value) => [`₹${Number(value ?? 0)}k/mo`, "Surplus"]}
                contentStyle={{
                  backgroundColor: "var(--nsr-surface-card)",
                  borderColor: "var(--nsr-border-interactive)",
                  borderRadius: "12px",
                  color: "var(--nsr-text-primary)",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="thousands" fill="var(--nsr-accent)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Accessible Parity Table */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-border-interactive/55 bg-surface/90">
        <table className="w-full min-w-[500px] border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-border-interactive/55 bg-elevated/60 text-[11px] uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 font-semibold">Metric</th>
              <th scope="col" className="px-4 py-2.5 font-semibold text-right">Baseline</th>
              <th scope="col" className="px-4 py-2.5 font-semibold text-right">Under Stress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            <tr>
              <th scope="row" className="px-4 py-2.5 font-medium text-foreground">
                Protection Shortfall
              </th>
              <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                {formatInrCompact(run.baselineShortfallInr)}
              </td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-primary dark:text-accent">
                {formatInrCompact(run.stressedShortfallInr)}
              </td>
            </tr>
            <tr>
              <th scope="row" className="px-4 py-2.5 font-medium text-foreground">
                Monthly Household Surplus
              </th>
              <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                {formatInrExact(run.monthlySurplusBeforeInr)}/mo
              </td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                {formatInrExact(run.monthlySurplusAfterInr)}/mo
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
