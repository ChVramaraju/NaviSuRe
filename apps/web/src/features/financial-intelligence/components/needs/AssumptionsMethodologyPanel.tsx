"use client";

import { AlertCircle, Calculator, RefreshCw, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { calculationAssumptionsSchema } from "../../model/financialIntelligenceSchemas";
import type {
  AssumptionProfileKind,
  CalculationAssumptionsInput,
  FinancialCalculationDisplayRun,
} from "../../model/financialIntelligenceTypes";
import type { CapabilityFeedbackState } from "../../store/useFinancialIntelligenceStore";
import { formatDateTimeDisplay } from "../../utils/formatFinancialDisplay";

interface AssumptionsMethodologyPanelProps {
  assumptions: CalculationAssumptionsInput;
  activeRun: FinancialCalculationDisplayRun | null;
  feedback: CapabilityFeedbackState;
  consentAllowed: boolean;
  onUpdateAssumptions: (patch: Partial<CalculationAssumptionsInput>) => void;
  onRunCalculation: () => Promise<void>;
}

const ASSUMPTION_PROFILES: Array<{
  id: AssumptionProfileKind;
  title: string;
  detail: string;
}> = [
  {
    id: "conservative",
    title: "Conservative (6% discount / 6.5% inflation)",
    detail: "Higher present-value cushion for prolonged inflation sensitivity.",
  },
  {
    id: "baseline",
    title: "Baseline (7% discount / 6% inflation)",
    detail: "Balanced standard Needs Approach and HLV parameterization.",
  },
  {
    id: "extended_horizon",
    title: "Extended Horizon (32-Year Tenure)",
    detail: "Covers longer dependency timelines and later retirement horizon.",
  },
];

export function AssumptionsMethodologyPanel({
  assumptions,
  activeRun,
  feedback,
  consentAllowed,
  onUpdateAssumptions,
  onRunCalculation,
}: AssumptionsMethodologyPanelProps) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const parsed = calculationAssumptionsSchema.safeParse(assumptions);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ??
          "Please review assumption selections and boundary acknowledgment.",
      );
      return;
    }
    setValidationError(null);
    await onRunCalculation();
  };

  return (
    <section
      aria-labelledby="assumptions-methodology-heading"
      data-testid="assumptions-methodology-panel"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="assumptions-methodology-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Calculation Assumptions & Methodology
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Transparent deterministic framing, explicit limitations, and life-vs-health insurance boundary.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={feedback.status === "loading" || !consentAllowed}
          data-testid="run-needs-calculation-btn"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover disabled:opacity-55"
        >
          {feedback.status === "loading" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {feedback.status === "loading"
              ? "Running Snapshot..."
              : "Run / Refresh Analysis"}
          </span>
        </Button>
      </div>

      {/* Assumption Profile Selector */}
      <fieldset className="mb-4">
        <legend className="mb-2 text-xs font-semibold text-foreground">
          Assumption Profile
        </legend>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {ASSUMPTION_PROFILES.map((profile) => {
            const active = assumptions.assumptionProfile === profile.id;
            return (
              <label
                key={profile.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                  active
                    ? "border-primary bg-primary/10 dark:border-accent dark:bg-accent/15"
                    : "border-border-interactive/60 bg-surface hover:bg-elevated/70"
                }`}
              >
                <input
                  type="radio"
                  name="assumptionProfile"
                  value={profile.id}
                  checked={active}
                  onChange={() =>
                    onUpdateAssumptions({ assumptionProfile: profile.id })
                  }
                  data-testid={`assumption-profile-${profile.id}`}
                  className="mt-0.5 accent-[var(--nsr-primary)]"
                />
                <span>
                  <span className="block text-xs font-semibold text-foreground">
                    {profile.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                    {profile.detail}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Group Cover Toggle & Mandatory Non-Health/Job-Loss Boundary */}
      <div className="space-y-3 rounded-xl border border-border-interactive/55 bg-surface/90 p-4">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs">
          <input
            type="checkbox"
            checked={assumptions.includeEmployerGroupCover}
            onChange={(event) =>
              onUpdateAssumptions({
                includeEmployerGroupCover: event.target.checked,
              })
            }
            data-testid="include-employer-cover-checkbox"
            className="mt-0.5 h-4 w-4 rounded accent-[var(--nsr-primary)]"
          />
          <span>
            <span className="font-semibold text-foreground">
              Include employer group term cover as a temporary offset
            </span>
            <span className="mt-0.5 block text-muted-foreground">
              If unchecked (recommended baseline caution), employer cover is excluded because coverage terminates upon switching or leaving employment.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 border-t border-border/70 pt-3 text-xs">
          <input
            type="checkbox"
            checked={assumptions.acknowledgesNonHealthJobLossBoundary}
            onChange={(event) => {
              setValidationError(null);
              onUpdateAssumptions({
                acknowledgesNonHealthJobLossBoundary: event.target.checked,
              });
            }}
            data-testid="boundary-acknowledgment-checkbox"
            className="mt-0.5 h-4 w-4 rounded accent-[var(--nsr-primary)]"
          />
          <span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <ShieldAlert className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              Life Insurance Scope Boundary (Required)
            </span>
            <span className="mt-0.5 block text-muted-foreground">
              I understand term life insurance protects dependents upon death and does not cover health/hospitalization bills or job-loss income replacement.
            </span>
          </span>
        </label>
      </div>

      {validationError ? (
        <div
          role="alert"
          data-testid="assumptions-validation-error"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs font-medium text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      ) : null}

      {feedback.status === "error" && feedback.message ? (
        <div
          role="alert"
          data-testid="needs-calculation-error"
          className="mt-3 flex flex-col gap-2 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback.message}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleSubmit()}
            className="h-8 shrink-0 rounded-full text-xs"
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Provenance & Methodology Notes */}
      {activeRun ? (
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border/75 pt-4 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Methodology & Assumptions Used
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-foreground">
              {activeRun.methodologyNotes.map((note) => (
                <li key={note} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary dark:bg-accent" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Explicit Engine Limitations & Provenance
            </h3>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Engine: <code className="font-mono">{activeRun.provenance.engineVersion}</code> ·
              Source: <code className="font-mono">{activeRun.provenance.computedBy}</code> ·
              Ran: {formatDateTimeDisplay(activeRun.provenance.computedAt)}
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              {activeRun.provenance.limitations.map((limitation) => (
                <li key={limitation} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-border-interactive" />
                  <span>{limitation}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}

