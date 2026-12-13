"use client";

import { Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { SavedScenarioComparison } from "../../model/financialIntelligenceTypes";
import {
  formatDateTimeDisplay,
  formatInrCompact,
} from "../../utils/formatFinancialDisplay";

interface SavedScenariosComparisonDrawerProps {
  savedComparisons: SavedScenarioComparison[];
  onRemoveSaved: (savedId: string) => void;
}

export function SavedScenariosComparisonDrawer({
  savedComparisons,
  onRemoveSaved,
}: SavedScenariosComparisonDrawerProps) {
  return (
    <section
      aria-labelledby="saved-comparisons-heading"
      data-testid="saved-scenarios-drawer"
      className="rounded-2xl border border-border-interactive/65 bg-card/95 p-5 shadow-xs sm:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="saved-comparisons-heading"
            className="font-serif text-lg font-semibold text-foreground sm:text-xl"
          >
            Saved Scenario Snapshots ({savedComparisons.length})
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Saved within your current Local Preview session for side-by-side reference.
          </p>
        </div>
      </div>

      {savedComparisons.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-interactive bg-surface/75 p-5 text-center text-xs text-muted-foreground">
          No scenario snapshots saved yet. Use “Save Comparison” above after comparing tenures.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {savedComparisons.map((item) => {
            const firstOpt = item.comparison.options[0];
            return (
              <article
                key={item.savedId}
                data-testid={`saved-comparison-${item.savedId}`}
                className="flex items-start justify-between gap-3 rounded-xl border border-border-interactive/55 bg-surface/90 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {item.label}
                    </h3>
                    <StatusBadge tone="neutral">
                      {item.persistenceMode === "local_preview_only"
                        ? "Session Preview"
                        : "Saved Live"}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Focus: {item.comparison.coverageFocus.replace("_", " ")} ·{" "}
                    {item.comparison.options.length} tenure(s)
                    {firstOpt
                      ? ` · First option ${formatInrCompact(firstOpt.proposedCoverInr)}`
                      : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Saved {formatDateTimeDisplay(item.savedAt)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveSaved(item.savedId)}
                  aria-label={`Remove saved comparison ${item.label}`}
                  data-testid={`remove-saved-comparison-${item.savedId}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-interactive bg-card text-muted-foreground transition-colors hover:border-rose-500/50 hover:text-rose-700 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

