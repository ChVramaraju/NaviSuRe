"use client";

import Link from "next/link";
import { EyeOff, FileLock2, ShieldCheck, Sparkles } from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import type { AdvisorConsentedCustomerBrief } from "../model/advisorPortalTypes";
import { formatIstSlotWindow } from "../services/advisorPortalAdapter";

export function CustomerContextSummaryDrawer({
  brief,
}: {
  brief: AdvisorConsentedCustomerBrief | null;
}) {
  const { m } = useAppMessages();

  if (!brief) {
    return (
      <div
        data-testid="consented-brief-empty"
        className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
      >
        Select an assigned enquiry or appointment owned by your advisor profile to inspect its
        consent-filtered brief.
      </div>
    );
  }

  return (
    <section
      data-testid="consented-customer-brief"
      aria-labelledby="consented-brief-heading"
      className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
            {m.advisorPortal.consentedBriefTitle}
          </p>
          <h3 id="consented-brief-heading" className="font-display text-lg font-semibold">
            {brief.customerDisplayName}
          </h3>
          <p className="text-xs text-muted-foreground">
            {brief.topic} · {formatIstSlotWindow(brief.scheduledStartsAt, brief.scheduledEndsAt)}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
          <span>
            {brief.sourceOrigin === "live_verified_api"
              ? "Live Verified API Brief"
              : brief.sourceOrigin === "customer_session_projection"
                ? "Live Session Projection"
                : "Synthetic Advisor Fixture"}
          </span>
        </span>
      </div>

      {/* Explicit Customer Scheduling Note */}
      <div className="rounded-xl border border-border/80 bg-surface/70 p-3.5">
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          Scheduling Context & Language ({brief.preferredLanguage.toUpperCase()} ·{" "}
          {brief.meetingMode.replace(/_/g, " ")})
        </p>
        <p className="mt-1 text-sm text-foreground">{brief.customerNotes}</p>
      </div>

      {/* Independent Flag 1: Financial Gap Summary */}
      <div
        data-testid="brief-financial-gap-block"
        className="rounded-xl border border-border/80 bg-surface/70 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            Protection Gap & Financial Summary
          </span>
          {brief.financialGapAccessStatus === "redacted_by_customer" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              {m.advisorPortal.redactedByCustomer}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {brief.sharedFinancialGapSummary ??
            "Customer kept income, liabilities, and estimated protection gap confidential. Ask gently or suggest running Needs Analysis during consultation."}
        </p>
      </div>

      {/* Independent Flag 2: Horizon & Dependents */}
      <div
        data-testid="brief-horizon-block"
        className="rounded-xl border border-border/80 bg-surface/70 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            Preferred Horizon & Family Dependents
          </span>
          {brief.horizonAccessStatus === "redacted_by_customer" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              {m.advisorPortal.redactedByCustomer}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {brief.sharedHorizonAndDependents ??
            "Household horizon and dependent preferences were withheld by the customer."}
        </p>
      </div>

      {/* Independent Flag 3: Shortlisted Plans */}
      <div
        data-testid="brief-shortlist-block"
        className="rounded-xl border border-border/80 bg-surface/70 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            Customer Shortlisted Products
          </span>
          {brief.shortlistAccessStatus === "redacted_by_customer" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              {m.advisorPortal.redactedByCustomer}
            </span>
          )}
        </div>
        {brief.sharedShortlistedPlanNames.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {brief.sharedShortlistedPlanNames.map((plan) => (
              <span
                key={plan}
                className="rounded-full border border-border-interactive bg-card px-2.5 py-0.5 text-xs font-medium text-foreground"
              >
                {plan}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            No shortlisted plans shared under current consent flags.
          </p>
        )}
      </div>

      {/* Non-Negotiable Privacy Isolation Locks */}
      <div className="grid gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-[11px] text-muted-foreground sm:grid-cols-2 dark:border-accent/25 dark:bg-accent/8">
        <div className="flex items-start gap-2">
          <FileLock2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" />
          <span>{m.advisorPortal.policyLensIsolated}</span>
        </div>
        <div className="flex items-start gap-2">
          <FileLock2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-accent" />
          <span>{m.advisorPortal.aiHistoryIsolated}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Link
          href="/advisor/ai"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Prepare Talking Points with Advisor AI</span>
        </Link>
        <Link
          href="/advisor/follow-ups"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-card"
        >
          <span>{m.advisorPortal.logFollowUp}</span>
        </Link>
      </div>
    </section>
  );
}
