"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { SavedSensitivityRun } from "../../model/financialIntelligenceTypes";
import {
  formatDateTimeDisplay,
  formatInrCompact,
} from "../../utils/formatFinancialDisplay";

interface SavedStressScenariosListProps {
  savedRuns: SavedSensitivityRun[];
  onLoadSavedParams: (run: SavedSensitivityRun) => void;
  onRemoveSavedRun: (savedId: string) => void;
}

export function SavedStressScenariosList({
  savedRuns,
  onLoadSavedParams,
  onRemoveSavedRun,
}: SavedStressScenariosListProps) {
  return (
    <section
      aria-labelledby="saved-stress-heading"
      data-testid="saved-stress-scenarios-list"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-3">
        <h2
          id="saved-stress-heading"
          className="font-serif text-lg font-semibold text-foreground sm:text-xl"
        >
          Saved Stress Scenarios ({savedRuns.length})
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Reload parameters or manage hypothetical stress runs saved during this preview session.
        </p>
      </div>

      {savedRuns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-interactive bg-surface/75 p-5 text-center text-xs text-muted-foreground">
          No FutureShield scenarios saved yet. Adjust a stress shock above and save to compare scenarios.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {savedRuns.map((item) => (
            <article
              key={item.savedId}
              data-testid={`saved-futureshield-${item.savedId}`}
              className="flex items-start justify-between gap-3 rounded-xl border border-border-interactive/55 bg-surface/90 p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {item.label}
                  </h3>
                  <StatusBadge tone="neutral">
                    {item.persistenceMode === "local_preview_only"
                      ? "Session Preview · Hypothetical"
                      : "Saved Live · Hypothetical"}
                  </StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground">
                  -{item.result.input.incomeShockPercent}% income · +
                  {item.result.input.expenseIncreasePercent}% expense · Stressed Shortfall{" "}
                  {formatInrCompact(item.result.stressedShortfallInr)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Saved {formatDateTimeDisplay(item.savedAt)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLoadSavedParams(item)}
                  aria-label={`Reload scenario ${item.label}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-interactive bg-card text-foreground transition-colors hover:bg-elevated"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSavedRun(item.savedId)}
                  aria-label={`Remove scenario ${item.label}`}
                  data-testid={`remove-saved-fs-${item.savedId}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-interactive bg-card text-muted-foreground transition-colors hover:border-rose-500/50 hover:text-rose-700 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

