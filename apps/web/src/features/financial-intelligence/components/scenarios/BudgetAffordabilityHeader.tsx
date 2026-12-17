"use client";

import { AlertCircle, BookmarkPlus, Play, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { scenarioComparisonRequestSchema } from "../../model/financialIntelligenceSchemas";
import type {
  AssumptionProfileKind,
  EngineFieldStatus,
  ScenarioComparisonRequest,
  ScenarioCoverageFocus,
} from "../../model/financialIntelligenceTypes";
import type { CapabilityFeedbackState } from "../../store/useFinancialIntelligenceStore";

interface BudgetAffordabilityHeaderProps {
  baselineRunId: string | null;
  budgetStatus: EngineFieldStatus;
  budgetValueInr: number | null;
  selectedTenures: number[];
  coverageFocus: ScenarioCoverageFocus;
  assumptionProfile: AssumptionProfileKind;
  feedback: CapabilityFeedbackState;
  consentAllowed: boolean;
  canSaveCurrent: boolean;
  onChangeBudget: (next: { value: number | null; status: EngineFieldStatus }) => void;
  onToggleTenure: (tenure: number) => void;
  onChangeCoverageFocus: (focus: ScenarioCoverageFocus) => void;
  onCompare: (request: ScenarioComparisonRequest) => Promise<void>;
  onSaveSnapshot: (label: string) => void;
}

const TENURE_OPTIONS = [15, 20, 25, 28, 35];

const COVERAGE_FOCUS_META: Array<{
  id: ScenarioCoverageFocus;
  label: string;
  hint: string;
}> = [
  {
    id: "balanced_needs",
    label: "Balanced Needs Cover",
    hint: "Sizes cover around Needs Approach obligations and affordability.",
  },
  {
    id: "gap_closing",
    label: "Gap-Closing Priority",
    hint: "Targets unmet household protection gap beyond existing portable cover.",
  },
  {
    id: "hlv_full",
    label: "Full HLV Ceiling",
    hint: "Evaluates full Human Life Value capitalization bands.",
  },
];

export function BudgetAffordabilityHeader({
  baselineRunId,
  budgetStatus,
  budgetValueInr,
  selectedTenures,
  coverageFocus,
  assumptionProfile,
  feedback,
  consentAllowed,
  canSaveCurrent,
  onChangeBudget,
  onToggleTenure,
  onChangeCoverageFocus,
  onCompare,
  onSaveSnapshot,
}: BudgetAffordabilityHeaderProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleCompareSubmit = async () => {
    const candidate: ScenarioComparisonRequest = {
      runId: baselineRunId ?? undefined,
      annualPremiumBudget: {
        value: budgetStatus === "known" ? budgetValueInr : budgetStatus === "zero" ? 0 : null,
        status: budgetStatus,
      },
      tenuresYears: selectedTenures,
      assumptionProfile,
      coverageFocus,
    };

    const parsed = scenarioComparisonRequestSchema.safeParse(candidate);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? "Please review scenario inputs.",
      );
      return;
    }

    setValidationError(null);
    await onCompare(parsed.data);
  };

  const handleSave = () => {
    const label =
      snapshotLabel.trim() ||
      `${coverageFocus.replace("_", " ")} (${selectedTenures.join("/")}y)`;
    onSaveSnapshot(label);
    setSnapshotLabel("");
    setSaveMessage(`Saved "${label}" to this session's comparison drawer.`);
  };

  return (
    <section
      aria-labelledby="scenario-controls-heading"
      data-testid="budget-affordability-header"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="scenario-controls-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Stated Budget, Policy Tenures & Coverage Focus
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Compare indicative premium bands and residual protection gaps side-by-side without guessing missing budget figures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => void handleCompareSubmit()}
            disabled={!consentAllowed || feedback.status === "loading"}
            data-testid="run-scenario-compare-btn"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover disabled:opacity-55"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {feedback.status === "loading" ? "Comparing..." : "Compare Scenarios"}
            </span>
          </Button>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. Annual Premium Budget */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="scenario-budget-amount"
              className="text-xs font-semibold text-foreground"
            >
              Annual Premium Budget (INR/yr)
            </label>
            <StatusBadge tone={budgetStatus === "known" ? "success" : "warning"}>
              {budgetStatus === "known"
                ? "Known"
                : budgetStatus === "zero"
                  ? "Explicitly ₹0"
                  : budgetStatus === "unknown"
                    ? "Unknown"
                    : "Not Provided"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Leave as Unknown / Not Provided if you have not decided an annual budget yet.
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              aria-label="Annual premium budget status"
              value={budgetStatus}
              onChange={(event) => {
                const nextStatus = event.target.value as EngineFieldStatus;
                onChangeBudget({
                  status: nextStatus,
                  value:
                    nextStatus === "known"
                      ? budgetValueInr ?? 36000
                      : nextStatus === "zero"
                        ? 0
                        : null,
                });
              }}
              data-testid="scenario-budget-status-select"
              className="h-9 rounded-lg border border-border-interactive bg-card px-2.5 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
            >
              <option value="known">Known Amount</option>
              <option value="zero">Explicitly ₹0</option>
              <option value="unknown">Unknown</option>
              <option value="not_provided">Not Provided</option>
            </select>

            <input
              id="scenario-budget-amount"
              type="number"
              min={0}
              step={1000}
              disabled={budgetStatus !== "known"}
              value={
                budgetStatus === "known" && budgetValueInr !== null
                  ? budgetValueInr
                  : ""
              }
              placeholder={
                budgetStatus === "zero"
                  ? "₹0 confirmed"
                  : budgetStatus === "unknown"
                    ? "Budget undisclosed"
                    : "e.g. 36000"
              }
              onChange={(event) => {
                const raw = event.target.value.trim();
                const parsed = raw ? Number(raw) : 0;
                onChangeBudget({
                  status: "known",
                  value: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                });
              }}
              data-testid="scenario-budget-amount-input"
              className="h-9 flex-1 rounded-lg border border-border-interactive bg-card px-3 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
            />
          </div>
        </div>

        {/* 2. Tenure Multi-Select */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <p className="text-xs font-semibold text-foreground">
            Compare Policy Tenures (1–4 Years)
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Select up to 4 tenures. Fixtures include 15, 20, 28, and 35 yrs (selecting 25 yrs demonstrates unavailable-tenure disclosure).
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {TENURE_OPTIONS.map((tenure) => {
              const selected = selectedTenures.includes(tenure);
              return (
                <button
                  key={tenure}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleTenure(tenure)}
                  data-testid={`scenario-tenure-chip-${tenure}`}
                  className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)] ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-card text-foreground hover:bg-elevated"
                  }`}
                >
                  {tenure} yrs
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Coverage Focus */}
        <div className="rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
          <p className="text-xs font-semibold text-foreground">
            Coverage Focus Strategy
          </p>
          <div className="mt-2.5 space-y-2">
            {COVERAGE_FOCUS_META.map((focus) => {
              const active = coverageFocus === focus.id;
              return (
                <label
                  key={focus.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                    active
                      ? "border-primary bg-primary/10 dark:border-accent dark:bg-accent/15"
                      : "border-border-interactive/50 bg-card hover:bg-elevated/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="scenarioCoverageFocus"
                    value={focus.id}
                    checked={active}
                    onChange={() => onChangeCoverageFocus(focus.id)}
                    data-testid={`coverage-focus-${focus.id}`}
                    className="mt-0.5 accent-[var(--nsr-primary)]"
                  />
                  <span>
                    <span className="block font-semibold text-foreground">
                      {focus.label}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {focus.hint}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Save Current Comparison Row */}
      {canSaveCurrent && consentAllowed ? (
        <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-border-interactive/55 bg-surface/85 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="save-comparison-label" className="text-xs font-semibold text-foreground">
              Save Snapshot:
            </label>
            <input
              id="save-comparison-label"
              type="text"
              value={snapshotLabel}
              onChange={(event) => {
                setSaveMessage(null);
                setSnapshotLabel(event.target.value);
              }}
              placeholder="Optional label (e.g. Conservative 28y Plan)"
              data-testid="save-comparison-label-input"
              className="h-9 flex-1 rounded-lg border border-border-interactive bg-card px-3 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)]"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSave}
            data-testid="save-comparison-btn"
            className="h-9 shrink-0 gap-1.5 rounded-full text-xs"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Comparison</span>
          </Button>
        </div>
      ) : null}

      {saveMessage ? (
        <p role="status" className="mt-2 text-xs font-medium text-primary dark:text-accent">
          {saveMessage}
        </p>
      ) : null}

      {validationError ? (
        <div
          role="alert"
          data-testid="scenario-validation-error"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      ) : null}

      {feedback.status === "error" && feedback.message ? (
        <div
          role="alert"
          data-testid="scenario-compare-error"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      ) : null}
    </section>
  );
}
