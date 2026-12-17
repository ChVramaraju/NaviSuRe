"use client";

import { Bot } from "lucide-react";
import { useState } from "react";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function RecommendationAuditExperience() {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const recommendationAudits = useAdminPortalStore((s) => s.recommendationAudits);
  const resolveRecommendationChallenge = useAdminPortalStore(
    (s) => s.resolveRecommendationChallenge,
  );

  return (
    <div data-testid="admin-recommendations-page" className="space-y-6">
      <header className="rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          OPS-002 / PROD-004 · Suitability & Rank Explanation Audit
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Recommendation Audit & Challenge Queue
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Verify customer-challenged recommendation runs, confirm deterministic hard-filter trace
          outputs, and escalate ambiguous suitability rules.
        </p>
      </header>

      <div className="space-y-3">
        {recommendationAudits.map((run) => (
          <article
            key={run.auditRunId}
            className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Bot className="mt-0.5 h-4 w-4 text-primary dark:text-accent" />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Run {run.auditRunId} · {run.customerAlias}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Hard Filters Passed: {run.hardFiltersPassedCount} · Failed:{" "}
                    {run.hardFiltersFailedCount}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-primary dark:bg-accent/15 dark:text-accent">
                {run.disposition.replace(/_/g, " ")}
              </span>
            </div>

            <p className="rounded-xl border border-border bg-surface/75 p-3 text-xs text-foreground">
              <strong>Challenge / Context:</strong> {run.challengeReason}
            </p>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={notes[run.auditRunId] ?? run.reviewerNote}
                onChange={(e) =>
                  setNotes((prev) => ({ ...prev, [run.auditRunId]: e.target.value }))
                }
                placeholder="Enter audit disposition explanation (min 10 chars)..."
                aria-label={`Audit explanation for ${run.auditRunId}`}
                className="min-w-[240px] flex-1 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
              />
              <button
                type="button"
                onClick={() =>
                  resolveRecommendationChallenge({
                    auditRunId: run.auditRunId,
                    disposition: "confirmed_deterministic",
                    note:
                      notes[run.auditRunId] ??
                      "Confirmed deterministic hard filter excluded higher-premium hybrid plan properly.",
                  })
                }
                className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
              >
                Confirm Deterministic Audit
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
