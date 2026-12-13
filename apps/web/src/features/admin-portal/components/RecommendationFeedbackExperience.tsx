"use client";

import { FileLock2, MessageSquare } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { useAdminPortalStore } from "../store/useAdminPortalStore";

export function RecommendationFeedbackExperience() {
  const [activeTab, setActiveTab] = useState<"policylens_review" | "feedback">("policylens_review");
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const policyLensReviews = useAdminPortalStore((s) => s.policyLensReviews);
  const feedbackItems = useAdminPortalStore((s) => s.feedbackItems);
  const resolvePolicyLensReview = useAdminPortalStore((s) => s.resolvePolicyLensReview);
  const triageFeedbackItem = useAdminPortalStore((s) => s.triageFeedbackItem);

  return (
    <div data-testid="admin-feedback-page" className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card/92 p-6 shadow-xs">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            OPS-002 / POL-002 · Human-in-the-Loop Escalations & Feedback
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
            PolicyLens Human Review & Feedback Triage
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Adjudicate uncertain PolicyLens claim flags using only cited verbatim snippets (no raw
            bulk document browsing) and resolve Customer/Advisor UX feedback.
          </p>
        </div>

        <div className="flex gap-2" role="group" aria-label="Switch escalation queue">
          <button
            type="button"
            aria-pressed={activeTab === "policylens_review"}
            onClick={() => setActiveTab("policylens_review")}
            className={cn(
              "rounded-xl border px-3 py-1.5 text-xs font-medium",
              activeTab === "policylens_review"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-interactive bg-surface text-foreground",
            )}
          >
            PolicyLens Human Review ({policyLensReviews.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "feedback"}
            onClick={() => setActiveTab("feedback")}
            className={cn(
              "rounded-xl border px-3 py-1.5 text-xs font-medium",
              activeTab === "feedback"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-interactive bg-surface text-foreground",
            )}
          >
            Platform Feedback ({feedbackItems.length})
          </button>
        </div>
      </header>

      {activeTab === "policylens_review" ? (
        <div className="space-y-4">
          {policyLensReviews.map((rev) => (
            <article
              key={rev.reviewId}
              className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">{rev.claimText}</p>
                  <p className="text-xs text-muted-foreground">
                    {rev.documentLabel} · Citation: {rev.citedSection}
                  </p>
                </div>
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-amber-800 dark:text-amber-200">
                  {rev.disposition.replace(/_/g, " ")}
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2.5 text-[11px] text-muted-foreground">
                <FileLock2 className="h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" />
                <span>
                  Verdict baseline: <strong>{rev.verdict}</strong> · Full customer upload remains
                  owner-isolated.
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={notesById[rev.reviewId] ?? rev.reviewerNote}
                  onChange={(e) =>
                    setNotesById((prev) => ({ ...prev, [rev.reviewId]: e.target.value }))
                  }
                  placeholder="Enter human-reviewer finding (min 10 chars)..."
                  aria-label={`Reviewer note for ${rev.reviewId}`}
                  className="min-w-[240px] flex-1 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() =>
                    resolvePolicyLensReview({
                      reviewId: rev.reviewId,
                      disposition: "confirmed_unknown",
                      note:
                        notesById[rev.reviewId] ??
                        "Confirmed Unknown pending official insurer wording.",
                    })
                  }
                  className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
                >
                  Confirm Unknown & Resolve
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {feedbackItems.map((fb) => (
            <article
              key={fb.feedbackId}
              className="space-y-3 rounded-2xl border border-border/80 bg-card/92 p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <MessageSquare className="mt-0.5 h-4 w-4 text-primary dark:text-accent" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{fb.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      From {fb.senderAlias} ({fb.sourcePortal}) · Category: {fb.category}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-semibold uppercase text-foreground">
                  {fb.status}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={notesById[fb.feedbackId] ?? fb.triageNote}
                  onChange={(e) =>
                    setNotesById((prev) => ({ ...prev, [fb.feedbackId]: e.target.value }))
                  }
                  placeholder="Log triage disposition note..."
                  className="min-w-[240px] flex-1 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs text-foreground"
                />
                <button
                  type="button"
                  onClick={() =>
                    triageFeedbackItem({
                      feedbackId: fb.feedbackId,
                      status: "resolved",
                      note: notesById[fb.feedbackId] ?? "Acknowledged and resolved in Local Preview.",
                    })
                  }
                  className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
                >
                  Mark Resolved
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
