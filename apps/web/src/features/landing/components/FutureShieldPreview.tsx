"use client";

import { RotateCcw, ShieldAlert } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatLakhs, FUTURESHIELD_PRESETS } from "../content/landingContent";
import { AnimatedValue, EDITORIAL_EASE } from "../motion/landingMotion";
import { cn } from "@/lib/cn";

/**
 * Interactive FutureShield demonstration unified across ADR-001 Light and Dark modes,
 * visualizing baseline-vs-stressed cashflow cushion and hypothetical sensitivity gap.
 */
export function FutureShieldPreview() {
  const [presetId, setPresetId] = useState<string>(FUTURESHIELD_PRESETS[1]!.id);
  const [incomeDropPct, setIncomeDropPct] = useState<number>(FUTURESHIELD_PRESETS[1]!.incomeDropPct);
  const [expenseRisePct, setExpenseRisePct] = useState<number>(
    FUTURESHIELD_PRESETS[1]!.expenseRisePct,
  );
  const [shockObligationLakhs, setShockObligationLakhs] = useState<number>(
    FUTURESHIELD_PRESETS[1]!.shockObligationLakhs,
  );
  const prefersReduced = useReducedMotion();

  const selectPreset = (id: string) => {
    const found = FUTURESHIELD_PRESETS.find((item) => item.id === id);
    if (!found) return;
    setPresetId(found.id);
    setIncomeDropPct(found.incomeDropPct);
    setExpenseRisePct(found.expenseRisePct);
    setShockObligationLakhs(found.shockObligationLakhs);
  };

  // Deterministic illustrative baseline household metrics (monthly ₹ thousands)
  const baselineIncomeK = 140;
  const baselineExpenseK = 82;
  const baselineCushionK = baselineIncomeK - baselineExpenseK; // ₹58k monthly

  const stressedIncomeK = Math.round(baselineIncomeK * (1 - incomeDropPct / 100));
  const stressedExpenseK = Math.round(baselineExpenseK * (1 + expenseRisePct / 100));
  const stressedCushionK = stressedIncomeK - stressedExpenseK;

  const baseGapLakhs = 110;
  const sensitivityGapLakhs = Math.round(
    baseGapLakhs + shockObligationLakhs + expenseRisePct * 1.4 + incomeDropPct * 0.65,
  );

  const resilienceYears = Math.max(
    1.5,
    Number((12 - incomeDropPct * 0.12 - expenseRisePct * 0.1 - shockObligationLakhs * 0.18).toFixed(1)),
  );

  const cushionRatioPct = Math.max(0, Math.min(100, Math.round((stressedCushionK / baselineCushionK) * 100)));
  const sensitivityRatioPct = Math.min(100, Math.round((sensitivityGapLakhs / 240) * 100));
  const baseCoverRatioPct = Math.min(100, Math.round((baseGapLakhs / 240) * 100));

  const affordabilityStatus =
    stressedCushionK >= 30
      ? { label: "Manageable cushion", tone: "success" as const }
      : stressedCushionK >= 10
        ? { label: "Tightened monthly budget", tone: "warning" as const }
        : { label: "Cashflow strained — staged cover review advisable", tone: "warning" as const };

  return (
    <div
      data-testid="futureshield-simulator"
      className="rounded-2xl border border-border bg-card p-5 text-foreground shadow-md sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase dark:text-accent">
            Hypothetical Sensitivity Simulator
          </p>
          <p className="mt-0.5 text-base font-semibold text-foreground">
            Explore Financial Pressure Before Decisions Are Tested
          </p>
        </div>

        <button
          type="button"
          onClick={() => selectPreset("baseline")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-elevated"
        >
          <RotateCcw className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          Reset to Baseline
        </button>
      </div>

      <div
        role="group"
        aria-label="Select hypothetical FutureShield scenario"
        className="mt-5 flex flex-wrap gap-2"
      >
        {FUTURESHIELD_PRESETS.map((preset) => {
          const active =
            presetId === preset.id &&
            incomeDropPct === preset.incomeDropPct &&
            expenseRisePct === preset.expenseRisePct &&
            shockObligationLakhs === preset.shockObligationLakhs;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => selectPreset(preset.id)}
              className={cn(
                "relative rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active
                  ? "text-primary-foreground"
                  : "border border-border-interactive bg-surface text-foreground hover:bg-elevated",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="futureshield-preset-pill"
                  transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                  className="absolute inset-0 rounded-lg bg-primary"
                />
              ) : null}
              <span className="relative z-10">{preset.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-xl border border-border bg-surface p-5 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="fs-income-drop" className="font-medium text-foreground">
                Household Income Disruption
              </label>
              <span className="font-semibold text-primary dark:text-accent">−{incomeDropPct}%</span>
            </div>
            <input
              id="fs-income-drop"
              type="range"
              min={0}
              max={50}
              step={5}
              value={incomeDropPct}
              onChange={(event) => {
                setPresetId("custom");
                setIncomeDropPct(Number(event.target.value));
              }}
              className="mt-2 h-2 w-full cursor-pointer accent-[#713B4A] dark:accent-[#D8B991]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>0% (Steady)</span>
              <span>−50% Disruption</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="fs-expense-rise" className="font-medium text-foreground">
                Household Living Expense Shift
              </label>
              <span className="font-semibold text-primary dark:text-accent">+{expenseRisePct}%</span>
            </div>
            <input
              id="fs-expense-rise"
              type="range"
              min={0}
              max={40}
              step={5}
              value={expenseRisePct}
              onChange={(event) => {
                setPresetId("custom");
                setExpenseRisePct(Number(event.target.value));
              }}
              className="mt-2 h-2 w-full cursor-pointer accent-[#713B4A] dark:accent-[#D8B991]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>0% Change</span>
              <span>+40% Costs</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="fs-shock-obligation" className="font-medium text-foreground">
                Unexpected One-Time Obligation
              </label>
              <span className="font-semibold text-primary dark:text-accent">
                {formatLakhs(shockObligationLakhs)}
              </span>
            </div>
            <input
              id="fs-shock-obligation"
              type="range"
              min={0}
              max={25}
              step={2}
              value={shockObligationLakhs}
              onChange={(event) => {
                setPresetId("custom");
                setShockObligationLakhs(Number(event.target.value));
              }}
              className="mt-2 h-2 w-full cursor-pointer accent-[#713B4A] dark:accent-[#D8B991]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>₹0</span>
              <span>₹25 L Responsibility</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 lg:col-span-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-4">
              <span className="text-xs text-muted-foreground">Monthly Budget Cushion</span>
              <div className="mt-1.5 flex items-baseline gap-2">
                <AnimatedValue
                  value={stressedCushionK}
                  format={(v) => `₹${Math.round(v)}k`}
                  className="text-2xl font-semibold text-foreground"
                />
                <span className="text-xs text-muted-foreground">vs ₹{baselineCushionK}k baseline</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-elevated">
                <motion.div
                  className="h-full rounded-full bg-secondary"
                  animate={{ width: `${cushionRatioPct}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.4, ease: EDITORIAL_EASE }}
                />
              </div>
              <div className="mt-3">
                <StatusBadge tone={affordabilityStatus.tone}>{affordabilityStatus.label}</StatusBadge>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4">
              <span className="text-xs text-muted-foreground">Hypothetical Cover Sensitivity</span>
              <div className="mt-1.5 flex items-baseline gap-2">
                <AnimatedValue
                  value={sensitivityGapLakhs}
                  format={formatLakhs}
                  className="text-2xl font-semibold text-primary dark:text-accent"
                />
                <span className="text-xs text-muted-foreground">vs {formatLakhs(baseGapLakhs)} base</span>
              </div>
              <div className="mt-3 space-y-1.5">
                <div className="relative h-2 overflow-hidden rounded-full bg-elevated">
                  <motion.div
                    className="h-full rounded-full bg-primary"
                    animate={{ width: `${sensitivityRatioPct}%` }}
                    transition={{ duration: prefersReduced ? 0 : 0.4, ease: EDITORIAL_EASE }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 w-0.5 bg-foreground/60"
                    style={{ left: `${baseCoverRatioPct}%` }}
                    title="Baseline level"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Unassisted reserve horizon:{" "}
                  <AnimatedValue
                    value={resilienceYears}
                    format={(v) => `${v.toFixed(1)} yrs`}
                    className="font-semibold text-foreground"
                  />
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4 text-xs leading-relaxed text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  Hypothetical Scenario Notice (Illustrative Only)
                </p>
                <p>
                  FutureShield models &ldquo;what-if&rdquo; sensitivity rather than predicting real
                  income shocks or promising crisis-proof premium affordability.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
