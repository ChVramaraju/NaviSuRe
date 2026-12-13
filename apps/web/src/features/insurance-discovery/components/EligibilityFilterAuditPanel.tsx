"use client";

import { CheckCircle2, ChevronDown, ChevronUp, Info, ShieldAlert, XCircle } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import type { DeterministicEligibilityAuditRow } from "../model/insuranceDiscoveryTypes";

export interface EligibilityFilterAuditPanelProps {
  hardFilterAudit: DeterministicEligibilityAuditRow[];
  nonRecommendedSummary: Array<{ productId: string; productName: string; reason: string }>;
  underwritingCaveat: string;
}

/**
 * Visibly separates Layer 2 (Deterministic Eligibility & Suitability Hard Filters executed BEFORE ranking)
 * from any downstream scoring or AI narrative, using documented rules only (Decision D4).
 */
export function EligibilityFilterAuditPanel({
  hardFilterAudit,
  nonRecommendedSummary,
  underwritingCaveat,
}: EligibilityFilterAuditPanelProps) {
  const [expandedRules, setExpandedRules] = useState(false);

  const passedCount = hardFilterAudit.filter(
    (row) => row.verdict === "eligible_and_suitable",
  ).length;
  const filteredOutCount = hardFilterAudit.filter(
    (row) => row.verdict === "filtered_out",
  ).length;

  return (
    <section
      aria-label="Deterministic eligibility and suitability hard filter audit"
      data-testid="eligibility-hard-filter-panel"
      className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-medium text-foreground">
              Deterministic Eligibility &amp; Suitability Gate (Runs Before Ranking)
            </h2>
            <StatusBadge tone="accent">Deterministic Rule Filter · Non-AI</StatusBadge>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Every product in the catalogue is audited first against documented entry age, sum
            assured capacity, horizon alignment, budget affordability, and core protection suitability.
            Plans failing any hard rule are excluded prior to factor ranking.
          </p>
        </div>

        <button
          type="button"
          data-testid="toggle-hard-filter-audit"
          aria-expanded={expandedRules}
          onClick={() => setExpandedRules((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
        >
          <span>{expandedRules ? "Hide Full Rule Ledger" : `Inspect All ${hardFilterAudit.length} Plans`}</span>
          {expandedRules ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Audit Counters Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border/75 bg-surface/85 p-3 text-xs">
          <p className="text-muted-foreground">Evaluated Before Ranking</p>
          <p className="mt-1 font-display text-xl font-medium text-foreground">
            {hardFilterAudit.length} Plans
          </p>
        </div>
        <div className="rounded-xl border border-emerald-700/25 bg-[var(--nsr-success-bg)]/40 p-3 text-xs">
          <p className="text-[var(--nsr-success-text)]">Passed Eligibility &amp; Suitability</p>
          <p className="mt-1 font-display text-xl font-medium text-[var(--nsr-success-text)]">
            {passedCount} Plans
          </p>
        </div>
        <div className="rounded-xl border border-[var(--nsr-warning-border)]/35 bg-[var(--nsr-warning-bg)]/40 p-3 text-xs">
          <p className="text-[var(--nsr-warning-text)]">Filtered Out Prior to Ranking</p>
          <p className="mt-1 font-display text-xl font-medium text-[var(--nsr-warning-text)]">
            {filteredOutCount} Plans
          </p>
        </div>
      </div>

      {/* Mandatory D4 Insurer Underwriting Boundary */}
      <div
        role="note"
        data-testid="underwriting-caveat-banner"
        className="flex items-start gap-2 rounded-xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/35 p-3 text-xs text-foreground"
      >
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nsr-warning-text)]"
          aria-hidden="true"
        />
        <span>{underwritingCaveat}</span>
      </div>

      {/* Concise Non-Recommended Summary Always Visible */}
      {nonRecommendedSummary.length > 0 ? (
        <div
          data-testid="non-recommended-summary-box"
          className="rounded-xl border border-border/80 bg-surface/80 p-3.5 space-y-2 text-xs"
        >
          <p className="font-semibold text-foreground">
            Why Non-Recommended Plans Were Excluded ({nonRecommendedSummary.length})
          </p>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {nonRecommendedSummary.map((item) => (
              <li
                key={item.productId}
                className="flex items-start gap-2 text-muted-foreground"
              >
                <XCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-warning-text)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-foreground">{item.productName}:</strong> {item.reason}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Full Rule-by-Rule Audit Ledger */}
      {expandedRules ? (
        <div className="space-y-2.5 border-t border-border/60 pt-3" data-testid="full-rule-ledger">
          {hardFilterAudit.map((row) => (
            <div
              key={row.productId}
              className="rounded-xl border border-border bg-surface/75 p-3.5 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-foreground">{row.productName}</strong>
                <StatusBadge
                  tone={
                    row.verdict === "eligible_and_suitable"
                      ? "success"
                      : row.verdict === "filtered_out"
                        ? "warning"
                        : "neutral"
                  }
                >
                  {row.verdict === "eligible_and_suitable"
                    ? "Eligible & Suitable"
                    : row.verdict === "filtered_out"
                      ? "Filtered Out"
                      : "Insufficient Input"}
                </StatusBadge>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {row.evaluatedRules.map((rule) => (
                  <div
                    key={rule.ruleKey}
                    className="flex items-start gap-1.5 rounded-lg border border-border/60 bg-card/85 p-2 text-[11px]"
                  >
                    {rule.passed === true ? (
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-success-text)]"
                        aria-hidden="true"
                      />
                    ) : rule.passed === false ? (
                      <XCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-error-text)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-warning-text)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-muted-foreground">{rule.explanation}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
