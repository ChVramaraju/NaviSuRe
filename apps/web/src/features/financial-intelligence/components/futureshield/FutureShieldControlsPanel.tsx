"use client";

import { Activity, AlertCircle, BookmarkPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { futureShieldScenarioRequestSchema } from "../../model/financialIntelligenceSchemas";
import type { CapabilityFeedbackState } from "../../store/useFinancialIntelligenceStore";
import { formatInrCompact, formatInrExact } from "../../utils/formatFinancialDisplay";

export interface FutureShieldPreset {
  id: string;
  label: string;
  description: string;
  incomeShockPercent: number;
  expenseIncreasePercent: number;
  tenureYears: number;
  proposedCoverInr: number;
}

export const FUTURESHIELD_PRESETS: FutureShieldPreset[] = [
  {
    id: "income_slowdown",
    label: "Income Slowdown",
    description: "-20% income contraction · +15% living expense inflation",
    incomeShockPercent: 20,
    expenseIncreasePercent: 15,
    tenureYears: 28,
    proposedCoverInr: 20_000_000,
  },
  {
    id: "medical_inflation_spike",
    label: "Living Cost Spike",
    description: "-10% income · +35% recurring expense surge",
    incomeShockPercent: 10,
    expenseIncreasePercent: 35,
    tenureYears: 28,
    proposedCoverInr: 20_000_000,
  },
  {
    id: "earner_disruption",
    label: "Major Earner Shock",
    description: "-40% income stress · +25% household commitments",
    incomeShockPercent: 40,
    expenseIncreasePercent: 25,
    tenureYears: 28,
    proposedCoverInr: 20_000_000,
  },
  {
    id: "combined_severe_stress",
    label: "Combined Severe Stress",
    description: "-30% income · +40% household expense shock",
    incomeShockPercent: 30,
    expenseIncreasePercent: 40,
    tenureYears: 25,
    proposedCoverInr: 15_000_000,
  },
];

interface FutureShieldControlsPanelProps {
  incomeShockPercent: number;
  expenseIncreasePercent: number;
  tenureYears: number;
  proposedCoverInr: number;
  activePresetId: string | undefined;
  activePresetLabel: string | undefined;
  feedback: CapabilityFeedbackState;
  consentAllowed: boolean;
  canSaveCurrent: boolean;
  onChangeParams: (next: {
    incomeShockPercent: number;
    expenseIncreasePercent: number;
    tenureYears: number;
    proposedCoverInr: number;
    presetId?: string;
    presetLabel?: string;
  }) => void;
  onSimulate: (payload: {
    incomeShockPercent: number;
    expenseIncreasePercent: number;
    tenureYears: number;
    proposedCoverInr: number;
    presetId?: string;
    presetLabel?: string;
  }) => Promise<void>;
  onSaveSnapshot: (label: string) => void;
}

export function FutureShieldControlsPanel({
  incomeShockPercent,
  expenseIncreasePercent,
  tenureYears,
  proposedCoverInr,
  activePresetId,
  activePresetLabel,
  feedback,
  consentAllowed,
  canSaveCurrent,
  onChangeParams,
  onSimulate,
  onSaveSnapshot,
}: FutureShieldControlsPanelProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const handleApplyPreset = (preset: FutureShieldPreset) => {
    setValidationError(null);
    const next = {
      incomeShockPercent: preset.incomeShockPercent,
      expenseIncreasePercent: preset.expenseIncreasePercent,
      tenureYears: preset.tenureYears,
      proposedCoverInr: preset.proposedCoverInr,
      presetId: preset.id,
      presetLabel: preset.label,
    };
    onChangeParams(next);
    if (consentAllowed) {
      void onSimulate(next);
    }
  };

  const handleRunSimulation = async () => {
    const candidate = {
      incomeShockPercent,
      expenseIncreasePercent,
      tenureYears,
      proposedCoverInr,
      presetId: activePresetId,
      presetLabel: activePresetLabel,
    };
    const parsed = futureShieldScenarioRequestSchema.safeParse(candidate);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? "Check simulation parameter bounds.",
      );
      return;
    }
    setValidationError(null);
    await onSimulate(parsed.data);
  };

  const handleSave = () => {
    const label =
      snapshotLabel.trim() ||
      activePresetLabel ||
      `Stress -${incomeShockPercent}% / +${expenseIncreasePercent}%`;
    onSaveSnapshot(label);
    setSnapshotLabel("");
    setSaveNotice(`Saved hypothetical scenario "${label}".`);
  };

  return (
    <section
      aria-labelledby="futureshield-controls-heading"
      data-testid="futureshield-controls-panel"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="futureshield-controls-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Stress-Test Parameters & Presets
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Adjust income shock, recurring expense growth, tenure, and proposed life cover using sliders or exact values.
          </p>
        </div>

        <Button
          type="button"
          disabled={!consentAllowed || feedback.status === "loading"}
          onClick={() => void handleRunSimulation()}
          data-testid="run-futureshield-btn"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover disabled:opacity-55"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {feedback.status === "loading"
              ? "Simulating..."
              : "Run Stress Simulation"}
          </span>
        </Button>
      </div>

      {/* Presets */}
      <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {FUTURESHIELD_PRESETS.map((preset) => {
          const selected = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              aria-pressed={selected}
              data-testid={`futureshield-preset-${preset.id}`}
              className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)] ${
                selected
                  ? "border-primary bg-primary/10 dark:border-accent dark:bg-accent/15"
                  : "border-border-interactive/60 bg-surface hover:bg-elevated/75"
              }`}
            >
              <span className="block text-xs font-semibold text-foreground">
                {preset.label}
              </span>
              <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">
                {preset.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Synced Sliders + Exact Numeric Inputs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Income Shock % */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fs-income-shock-number"
              className="text-xs font-semibold text-foreground"
            >
              Income Shock (% Reduction)
            </label>
            <input
              id="fs-income-shock-number"
              type="number"
              min={0}
              max={90}
              value={incomeShockPercent}
              onChange={(event) =>
                onChangeParams({
                  incomeShockPercent: Number(event.target.value) || 0,
                  expenseIncreasePercent,
                  tenureYears,
                  proposedCoverInr,
                })
              }
              data-testid="fs-income-shock-number"
              className="h-8 w-20 rounded-lg border border-border-interactive bg-card px-2 text-right text-xs font-semibold text-foreground"
            />
          </div>
          <input
            aria-label="Income shock percentage slider"
            type="range"
            min={0}
            max={90}
            step={5}
            value={Math.min(90, Math.max(0, incomeShockPercent))}
            onChange={(event) =>
              onChangeParams({
                incomeShockPercent: Number(event.target.value),
                expenseIncreasePercent,
                tenureYears,
                proposedCoverInr,
              })
            }
            data-testid="fs-income-shock-slider"
            className="mt-3 w-full accent-[var(--nsr-primary)]"
          />
          <p className="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>0% (No drop)</span>
            <span>90% (Extreme contraction)</span>
          </p>
        </div>

        {/* Expense Increase % */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fs-expense-increase-number"
              className="text-xs font-semibold text-foreground"
            >
              Expense Increase (% Rise)
            </label>
            <input
              id="fs-expense-increase-number"
              type="number"
              min={0}
              max={150}
              value={expenseIncreasePercent}
              onChange={(event) =>
                onChangeParams({
                  incomeShockPercent,
                  expenseIncreasePercent: Number(event.target.value) || 0,
                  tenureYears,
                  proposedCoverInr,
                })
              }
              data-testid="fs-expense-increase-number"
              className="h-8 w-20 rounded-lg border border-border-interactive bg-card px-2 text-right text-xs font-semibold text-foreground"
            />
          </div>
          <input
            aria-label="Expense increase percentage slider"
            type="range"
            min={0}
            max={150}
            step={5}
            value={Math.min(150, Math.max(0, expenseIncreasePercent))}
            onChange={(event) =>
              onChangeParams({
                incomeShockPercent,
                expenseIncreasePercent: Number(event.target.value),
                tenureYears,
                proposedCoverInr,
              })
            }
            data-testid="fs-expense-increase-slider"
            className="mt-3 w-full accent-[var(--nsr-primary)]"
          />
          <p className="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>0% (Flat expenses)</span>
            <span>150% (Severe inflation)</span>
          </p>
        </div>

        {/* Tenure Years */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fs-tenure-number"
              className="text-xs font-semibold text-foreground"
            >
              Policy Horizon (Years)
            </label>
            <input
              id="fs-tenure-number"
              type="number"
              min={5}
              max={50}
              value={tenureYears}
              onChange={(event) =>
                onChangeParams({
                  incomeShockPercent,
                  expenseIncreasePercent,
                  tenureYears: Number(event.target.value) || 5,
                  proposedCoverInr,
                })
              }
              data-testid="fs-tenure-number"
              className="h-8 w-20 rounded-lg border border-border-interactive bg-card px-2 text-right text-xs font-semibold text-foreground"
            />
          </div>
          <input
            aria-label="Policy horizon years slider"
            type="range"
            min={5}
            max={50}
            step={1}
            value={Math.min(50, Math.max(5, tenureYears))}
            onChange={(event) =>
              onChangeParams({
                incomeShockPercent,
                expenseIncreasePercent,
                tenureYears: Number(event.target.value),
                proposedCoverInr,
              })
            }
            className="mt-3 w-full accent-[var(--nsr-primary)]"
          />
          <p className="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>5 yrs</span>
            <span>50 yrs</span>
          </p>
        </div>

        {/* Proposed Cover INR */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="fs-cover-number"
              className="text-xs font-semibold text-foreground"
            >
              Proposed Cover ({formatInrCompact(proposedCoverInr)})
            </label>
            <input
              id="fs-cover-number"
              type="number"
              min={100000}
              max={500000000}
              step={500000}
              value={proposedCoverInr}
              onChange={(event) =>
                onChangeParams({
                  incomeShockPercent,
                  expenseIncreasePercent,
                  tenureYears,
                  proposedCoverInr: Number(event.target.value) || 100000,
                })
              }
              data-testid="fs-cover-number"
              className="h-8 w-32 rounded-lg border border-border-interactive bg-card px-2 text-right text-xs font-semibold text-foreground"
            />
          </div>
          <input
            aria-label="Proposed cover slider"
            type="range"
            min={1000000}
            max={50000000}
            step={500000}
            value={Math.min(50000000, Math.max(1000000, proposedCoverInr))}
            onChange={(event) =>
              onChangeParams({
                incomeShockPercent,
                expenseIncreasePercent,
                tenureYears,
                proposedCoverInr: Number(event.target.value),
              })
            }
            className="mt-3 w-full accent-[var(--nsr-primary)]"
          />
          <p className="mt-1 flex justify-between text-[11px] text-muted-foreground">
            <span>{formatInrExact(proposedCoverInr)}</span>
            <span>₹5 Cr slider (up to ₹50 Cr numeric)</span>
          </p>
        </div>
      </div>

      {/* Save Row */}
      {canSaveCurrent && consentAllowed ? (
        <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-border-interactive/55 bg-surface/85 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="save-fs-label" className="text-xs font-semibold text-foreground">
              Save Stress Run:
            </label>
            <input
              id="save-fs-label"
              type="text"
              value={snapshotLabel}
              onChange={(event) => {
                setSaveNotice(null);
                setSnapshotLabel(event.target.value);
              }}
              placeholder="Optional scenario name"
              data-testid="save-futureshield-label-input"
              className="h-9 flex-1 rounded-lg border border-border-interactive bg-card px-3 text-xs text-foreground"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSave}
            data-testid="save-futureshield-btn"
            className="h-9 shrink-0 gap-1.5 rounded-full text-xs"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Sensitivity Run</span>
          </Button>
        </div>
      ) : null}

      {saveNotice ? (
        <p role="status" className="mt-2 text-xs font-medium text-primary dark:text-accent">
          {saveNotice}
        </p>
      ) : null}

      {validationError ? (
        <div
          role="alert"
          data-testid="futureshield-validation-error"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      ) : null}

      {feedback.status === "error" && feedback.message ? (
        <div
          role="alert"
          data-testid="futureshield-sim-error"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      ) : null}
    </section>
  );
}

