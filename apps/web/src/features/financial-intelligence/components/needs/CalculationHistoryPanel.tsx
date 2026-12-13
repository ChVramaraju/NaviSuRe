"use client";

import { Clock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { FinancialCalculationDisplayRun } from "../../model/financialIntelligenceTypes";
import type { CapabilityFeedbackState } from "../../store/useFinancialIntelligenceStore";
import {
  formatDateTimeDisplay,
  formatInrCompact,
} from "../../utils/formatFinancialDisplay";

interface CalculationHistoryPanelProps {
  runs: FinancialCalculationDisplayRun[];
  selectedRunId: string | null;
  feedback: CapabilityFeedbackState;
  consentAllowed: boolean;
  onSelectRun: (runId: string) => void;
  onRefreshHistory: () => Promise<void>;
}

export function CalculationHistoryPanel({
  runs,
  selectedRunId,
  feedback,
  consentAllowed,
  onSelectRun,
  onRefreshHistory,
}: CalculationHistoryPanelProps) {
  return (
    <section
      aria-labelledby="calculation-history-heading"
      data-testid="calculation-history-panel"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="calculation-history-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Calculation Run History
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Compare synthetic assumption profiles cleanly across saved snapshots.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={feedback.status === "loading" || !consentAllowed}
          onClick={() => void onRefreshHistory()}
          data-testid="refresh-history-btn"
          className="h-9 gap-1.5 rounded-full text-xs"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${feedback.status === "loading" ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh History</span>
        </Button>
      </div>

      {feedback.status === "error" && feedback.message ? (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-rose-500/45 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200"
        >
          {feedback.message}
        </div>
      ) : null}

      {runs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-interactive bg-surface/75 p-5 text-center text-xs text-muted-foreground">
          {consentAllowed
            ? "No calculation runs loaded yet. Run an analysis above to inspect snapshots."
            : "History is cleared while Financial Analysis consent is paused."}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {runs.map((item) => {
            const isSelected = item.runId === selectedRunId;
            return (
              <button
                key={item.runId}
                type="button"
                onClick={() => onSelectRun(item.runId)}
                aria-pressed={isSelected}
                data-testid={`history-run-${item.runId}`}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-[var(--nsr-focus-ring)] ${
                  isSelected
                    ? "border-primary bg-primary/10 shadow-xs dark:border-accent dark:bg-accent/15"
                    : "border-border-interactive/60 bg-surface hover:bg-elevated/75"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {item.runId}
                    </span>
                    <StatusBadge tone={isSelected ? "success" : "neutral"}>
                      {item.selectedAssumptionProfile.replace("_", " ")}
                    </StatusBadge>
                  </div>
                  <p className="font-serif text-lg font-semibold text-foreground">
                    Gap {formatInrCompact(item.protectionGapInr)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    HLV {formatInrCompact(item.hlvRecommendedCoverInr)} · Needs{" "}
                    {formatInrCompact(item.needsApproachCoverInr)} ·{" "}
                    {item.recommendedTenureYears} yrs
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{formatDateTimeDisplay(item.provenance.computedAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
