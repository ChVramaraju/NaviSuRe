"use client";

import { Building2, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FinancialCalculationDisplayRun } from "../../model/financialIntelligenceTypes";
import {
  formatInrCompact,
  formatInrExact,
} from "../../utils/formatFinancialDisplay";

interface AssetsLiabilitiesBridgeCardProps {
  run: FinancialCalculationDisplayRun;
  illiquidPropertyContextInr: number | null;
  includeEmployerGroupCover: boolean;
}

interface BridgeRow {
  id: string;
  label: string;
  shortLabel: string;
  treatment: "Addition (+)" | "Eligible Offset (-)" | "Net Result (=)";
  amountInr: number;
  amountLakhs: number;
  rationale: string;
  barColor: string;
}

export function AssetsLiabilitiesBridgeCard({
  run,
  illiquidPropertyContextInr,
  includeEmployerGroupCover,
}: AssetsLiabilitiesBridgeCardProps) {
  const { itemizedBreakdown } = run;

  const bridgeRows: BridgeRow[] = [
    {
      id: "income_replacement",
      label: "Income Replacement",
      shortLabel: "Income",
      treatment: "Addition (+)",
      amountInr: itemizedBreakdown.incomeReplacementInr,
      amountLakhs: Number((itemizedBreakdown.incomeReplacementInr / 100_000).toFixed(1)),
      rationale: "Present-value living expenses & dependent household continuity",
      barColor: "var(--nsr-primary)",
    },
    {
      id: "liabilities",
      label: "Loans & Liabilities",
      shortLabel: "Loans",
      treatment: "Addition (+)",
      amountInr: itemizedBreakdown.liabilitiesToClearInr,
      amountLakhs: Number((itemizedBreakdown.liabilitiesToClearInr / 100_000).toFixed(1)),
      rationale: "Outstanding debt cleared once (never double-counted inside household cashflow)",
      barColor: "var(--nsr-secondary)",
    },
    {
      id: "goals",
      label: "Education & Goals",
      shortLabel: "Goals",
      treatment: "Addition (+)",
      amountInr: itemizedBreakdown.educationAndLongTermGoalsInr,
      amountLakhs: Number((itemizedBreakdown.educationAndLongTermGoalsInr / 100_000).toFixed(1)),
      rationale: "Milestone funding targets kept distinct from regular expenses",
      barColor: "var(--nsr-accent)",
    },
    {
      id: "liquid_offset",
      label: "Liquid Assets Offset",
      shortLabel: "Liquid",
      treatment: "Eligible Offset (-)",
      amountInr: itemizedBreakdown.eligibleLiquidAssetsOffsetInr,
      amountLakhs: Number(
        (itemizedBreakdown.eligibleLiquidAssetsOffsetInr / 100_000).toFixed(1),
      ),
      rationale: "Liquid savings/FD/PF eligible for immediate offset; illiquid property excluded",
      barColor: "var(--nsr-success-text)",
    },
    {
      id: "existing_cover",
      label: "Existing Life Cover",
      shortLabel: "Existing",
      treatment: "Eligible Offset (-)",
      amountInr: itemizedBreakdown.existingLifeCoverOffsetInr,
      amountLakhs: Number(
        (itemizedBreakdown.existingLifeCoverOffsetInr / 100_000).toFixed(1),
      ),
      rationale: includeEmployerGroupCover
        ? "Includes personal + employer group term cover (employer cover stops if employment changes)"
        : "Personal life cover only; portable across career transitions",
      barColor: "var(--nsr-info-text)",
    },
    {
      id: "protection_gap",
      label: "Net Protection Gap",
      shortLabel: "Net Gap",
      treatment: "Net Result (=)",
      amountInr: run.protectionGapInr,
      amountLakhs: Number((run.protectionGapInr / 100_000).toFixed(1)),
      rationale: "Unmet life cover required beyond eligible offsets",
      barColor: "var(--nsr-primary)",
    },
  ];

  return (
    <section
      aria-labelledby="needs-bridge-heading"
      data-testid="assets-liabilities-bridge-card"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="needs-bridge-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Assets, Liabilities & Protection Gap Bridge
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Every rupee of need, offset, and existing cover is separated cleanly with zero double counting.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border-interactive bg-surface px-3 py-1 text-[11px] font-medium text-foreground">
          <CheckCircle2 className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          Zero Double Counting Applied
        </span>
      </div>

      {/* Visual Recharts Bridge Chart */}
      <div
        role="region"
        className="mb-5 h-64 w-full rounded-xl border border-border-interactive/45 bg-surface/85 p-3"
        aria-label="Chart of income replacement, liabilities, education goals, offsets, and net protection gap in INR Lakhs"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={bridgeRows}
            margin={{ top: 12, right: 16, left: 4, bottom: 12 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--nsr-border-subtle)" />
            <XAxis
              dataKey="shortLabel"
              tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
              interval={0}
              height={34}
            />
            <YAxis
              tick={{ fill: "var(--nsr-text-muted)", fontSize: 11 }}
              tickFormatter={(value: number) => `₹${value}L`}
            />
            <Tooltip
              formatter={(value) => [`₹${Number(value ?? 0)} Lakhs`, "Amount"]}
              contentStyle={{
                backgroundColor: "var(--nsr-surface-card)",
                borderColor: "var(--nsr-border-interactive)",
                borderRadius: "12px",
                color: "var(--nsr-text-primary)",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="amountLakhs" radius={[6, 6, 0, 0]}>
              {bridgeRows.map((row) => (
                <Cell key={row.id} fill={row.barColor} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Accessible Itemized Bridge Table (exact parity with chart) */}
      <div className="overflow-x-auto rounded-xl border border-border-interactive/55 bg-surface/90">
        <table
          className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm"
          data-testid="needs-bridge-table"
        >
          <thead>
            <tr className="border-b border-border-interactive/55 bg-elevated/60 text-[11px] uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Component
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Treatment
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold text-right">
                Amount
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Why Included / Excluded
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {bridgeRows.map((row) => (
              <tr key={row.id} className="hover:bg-elevated/40">
                <th scope="row" className="px-4 py-2.5 font-medium text-foreground">
                  {row.label}
                </th>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                  {row.treatment}
                </td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                  <span>{formatInrCompact(row.amountInr)}</span>
                  <span className="block text-[11px] font-normal text-muted-foreground">
                    {formatInrExact(row.amountInr)}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  {row.rationale}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Guardrails: Illiquid Property Exclusion + Employer Portability */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          data-testid="illiquid-property-exclusion-callout"
          className="flex items-start gap-2.5 rounded-xl border border-border-interactive/60 bg-elevated/65 p-3.5 text-xs"
        >
          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Illiquid Real Estate Strictly Excluded from Offset
            </p>
            <p className="leading-relaxed text-muted-foreground">
              Non-liquid assets (such as primary residence or land
              {illiquidPropertyContextInr !== null
                ? `: ${formatInrCompact(illiquidPropertyContextInr)}`
                : ""}
              ) cannot settle immediate family expenses and are never deducted from required life cover.
            </p>
          </div>
        </div>

        <div
          data-testid="employer-portability-callout"
          className="flex items-start gap-2.5 rounded-xl border border-border-interactive/60 bg-elevated/65 p-3.5 text-xs"
        >
          {includeEmployerGroupCover ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Employer Group Cover Portability Check
            </p>
            <p className="leading-relaxed text-muted-foreground">
              {includeEmployerGroupCover
                ? "Employer group term cover is currently included in offsets. Remember employer policies terminate if you leave your job."
                : "Employer group cover is treated cautiously and excluded from portable baseline cover so your family stays protected between jobs."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
