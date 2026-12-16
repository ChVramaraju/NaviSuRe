"use client";

import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  Compass,
  FileSearch,
  Lock,
  MicOff,
  ShieldAlert,
  Target,
  UserCog,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type {
  AdvisorDirectoryEntry,
  AuthProviderCapabilities,
  AvailabilitySlot,
  ConsentRecord,
  CustomerDiscoveryProfile,
  FinancialCalculationRun,
  InsuranceProduct,
  NotificationPreferences,
  PolicyLensDocumentAnalysis,
  RecommendationRun,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import { CONSENT_CATALOG_ITEMS, CONSENT_PLATFORM_BASELINES } from "../model/customerSettingsSchemas";
import type { SyntheticCustomerActivityItem } from "@/services/mock-data";

export type FeaturePreviewTopic =
  | "financial-health"
  | "find-insurance"
  | "futureshield"
  | "policylens"
  | "advisors"
  | "notifications"
  | "privacy"
  | "account"
  | "ai-advisor"
  | "voice-ai"
  | "education"
  | null;

export interface FeaturePreviewModalProps {
  topic: FeaturePreviewTopic;
  onClose: () => void;
  latestRun: FinancialCalculationRun | null;
  syntheticProfile: CustomerDiscoveryProfile | null;
  products: InsuranceProduct[];
  recommendationRun: RecommendationRun | null;
  policyAnalyses: PolicyLensDocumentAnalysis[];
  advisors: AdvisorDirectoryEntry[];
  sampleSlots: AvailabilitySlot[];
  notificationPrefs: NotificationPreferences;
  voiceStatus: VoiceProviderStatus;
  consents: ConsentRecord[];
  platformAcknowledged: boolean;
  syntheticActivity: SyntheticCustomerActivityItem[];
  authCapabilities?: AuthProviderCapabilities;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function FeaturePreviewModal({
  topic,
  onClose,
  latestRun,
  syntheticProfile,
  products,
  recommendationRun,
  policyAnalyses,
  advisors,
  sampleSlots,
  notificationPrefs,
  voiceStatus,
  consents,
  platformAcknowledged,
  syntheticActivity,
}: FeaturePreviewModalProps) {
  useEffect(() => {
    if (!topic) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [topic, onClose]);

  if (!topic) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feature-preview-modal-title"
      data-testid="feature-preview-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171213]/65 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border-interactive bg-card p-6 text-xs text-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1">
            <h2
              id="feature-preview-modal-title"
              className="font-display text-2xl font-medium text-foreground"
            >
              {topic === "financial-health"
                ? "My Financial Health · Deterministic Needs Preview"
                : topic === "find-insurance"
                  ? "Find My Insurance · Synthetic Catalog & Suitability"
                  : topic === "futureshield"
                    ? "FutureShield · Hypothetical Sensitivity Preview"
                    : topic === "policylens"
                      ? "PolicyLens · Evidence & Human Review Excerpt"
                      : topic === "advisors"
                        ? "Advisors & Appointments Overview"
                        : topic === "notifications"
                          ? "Notifications, Activity & Voice AI Readiness"
                          : topic === "privacy"
                            ? "Privacy & Consent Overview"
                            : topic === "account"
                              ? "Account Settings & Security Boundaries"
                              : topic === "ai-advisor"
                                ? "Unified Conversational AI Advisor (Stage F5)"
                                : topic === "voice-ai"
                                  ? "Voice AI Sessions & Handoff (Stage F5)"
                                  : "Life Insurance Education & FAQ Guide"}
            </h2>
            <p className="text-muted-foreground">
              Honest fixture preview aligned with approved NaviSuRe contracts — upcoming routes are
              explicitly badged and never emit 404 requests.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close inspection dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="mt-4 space-y-4">
          {topic === "financial-health" && latestRun ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="warning">Synthetic Demo Calculation</StatusBadge>
                <StatusBadge tone="success">FIN-001 Live · /needs-analysis</StatusBadge>
                <StatusBadge tone="neutral">Engine {latestRun.provenance.engineVersion}</StatusBadge>
              </div>
              <dl className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">HLV Recommended Cover</dt>
                  <dd className="font-display text-lg font-medium">
                    {formatInr(latestRun.hlvRecommendedCoverInr)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Needs Approach Cover</dt>
                  <dd className="font-display text-lg font-medium">
                    {formatInr(latestRun.needsApproachCoverInr)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Estimated Protection Gap</dt>
                  <dd className="font-display text-lg font-semibold text-primary dark:text-accent">
                    {formatInr(latestRun.protectionGapInr)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Estimated Affordable Annual Premium</dt>
                  <dd className="font-semibold">
                    {formatInr(latestRun.estimatedAffordablePremiumInr)}/yr ({latestRun.affordabilityStatus.replace(/_/g, " ")})
                  </dd>
                </div>
              </dl>

              <div className="rounded-xl border border-border bg-surface/85 p-3.5 space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <BarChart3 className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                  <span>Itemized Fixture Breakdown (Zero Double Counting)</span>
                </p>
                <p className="text-muted-foreground">
                  Income replacement {formatInr(latestRun.itemizedBreakdown.incomeReplacementInr)} +
                  Liabilities {formatInr(latestRun.itemizedBreakdown.liabilitiesToClearInr)} +
                  Education goals {formatInr(latestRun.itemizedBreakdown.educationAndLongTermGoalsInr)} −
                  Eligible liquid cash {formatInr(latestRun.itemizedBreakdown.eligibleLiquidAssetsOffsetInr)} −
                  Employer cover {formatInr(latestRun.itemizedBreakdown.existingLifeCoverOffsetInr)}.
                </p>
                {syntheticProfile?.goals[0] ? (
                  <p className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
                    <Target className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                    <span>
                      Fixture goal: {syntheticProfile.goals[0].title} (
                      {formatInr(syntheticProfile.goals[0].targetAmountInr)} by{" "}
                      {syntheticProfile.goals[0].targetYear}). Non-liquid real estate (₹55,00,000) is
                      excluded from liquid offsets.
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-border bg-elevated p-3 text-[11px] text-muted-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-warning-text)]" aria-hidden="true" />
                <span>
                  {latestRun.provenance.limitations.join(" ")} Missing inputs flagged:{" "}
                  {latestRun.provenance.missingInputs.map((m) => m.replace(/_/g, " ")).join(", ")}.
                  Explore{" "}
                  <Link href="/needs-analysis/scenarios" className="font-semibold text-primary underline dark:text-accent">
                    Scenarios &amp; Affordability
                  </Link>{" "}
                  to weigh tenures against budget fit.
                </span>
              </div>
            </>
          ) : null}

          {topic === "find-insurance" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="warning">{products.length} Synthetic Demo Products</StatusBadge>
                <StatusBadge tone="success">ADR-002 F4 Live · /products, /recommendations, /compare</StatusBadge>
              </div>
              {recommendationRun?.recommendations[0] ? (
                <div className="rounded-xl border border-border-interactive bg-surface p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Compass className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                      <span>{recommendationRun.recommendations[0].product.productName}</span>
                    </span>
                    <StatusBadge tone="accent">Sample Rank #1</StatusBadge>
                  </div>
                  <p className="text-muted-foreground">
                    {recommendationRun.recommendations[0].suitabilitySummary}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    <strong>Eligibility Hard Filter Audit:</strong>{" "}
                    {recommendationRun.hardFilterAudit.map((h) => `${h.productName}: ${h.suitable ? "Passed" : "Filtered Out"}`).join(" · ")}
                  </p>
                </div>
              ) : null}
              <p className="text-muted-foreground">
                Open interactive{" "}
                <Link href="/products" className="font-semibold text-primary underline dark:text-accent">
                  Product Catalogue (/products)
                </Link>
                ,{" "}
                <Link href="/recommendations" className="font-semibold text-primary underline dark:text-accent">
                  Personalized Suitability (/recommendations)
                </Link>
                , or{" "}
                <Link href="/compare" className="font-semibold text-primary underline dark:text-accent">
                  Plan Comparison (/compare)
                </Link>
                .
              </p>
            </>
          ) : null}

          {topic === "futureshield" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="warning">Hypothetical Sensitivity Analysis Only</StatusBadge>
                <StatusBadge tone="success">FIN-003 Live · /future-shield</StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-muted-foreground">
                <p>
                  FutureShield lets you stress-test income drops (0%–90%), household inflation shocks
                  (0%–150%), tenure choices (5–50 yrs), and proposed cover levels against your baseline
                  Needs calculation.
                </p>
                <p className="flex items-start gap-2 pt-1 text-[var(--nsr-warning-text)]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Outputs remain strictly hypothetical sensitivity projections — never guaranteed
                    forecasts or crisis-proof affordability claims.
                  </span>
                </p>
              </div>
            </>
          ) : null}

          {topic === "policylens" && policyAnalyses[0] ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="warning">Synthetic Document Excerpt</StatusBadge>
                <StatusBadge tone="success">POL-001 Live · /policy-lens</StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2">
                <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
                  <FileSearch className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                  <span>{policyAnalyses[0].fileName}</span>
                </p>
                <p className="text-muted-foreground">
                  <strong className="text-foreground">Verbatim wording:</strong>{" "}
                  {policyAnalyses[0].sections[0]?.verbatimWording}
                </p>
                <p className="text-muted-foreground">
                  <strong className="text-foreground">Claim verdict:</strong>{" "}
                  {policyAnalyses[0].claims[0]?.claimText} →{" "}
                  <strong>Unknown / Requires Human Review</strong> —{" "}
                  {policyAnalyses[0].claims[0]?.aiExplanation}
                </p>
              </div>
            </>
          ) : null}

          {topic === "advisors" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="warning">{advisors.length} Synthetic Advisors</StatusBadge>
                <StatusBadge tone="info">Stage F6 Upcoming · /advisors &amp; /appointments</StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-muted-foreground">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Calendar className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  <span>No live appointments booked in Local Preview</span>
                </p>
                <p>
                  Sample directory includes {advisors.filter((a) => a.verificationStatus === "verified").length}{" "}
                  verified synthetic advisors and sample open slot ({sampleSlots.find((s) => !s.isBooked)?.startsAt ?? "2026-12-12T10:00:00+05:30"}). Real booking &amp; 409 double-booking
                  prevention connect with PostgreSQL transactions in Stage 8 / F6.
                </p>
              </div>
            </>
          ) : null}

          {topic === "notifications" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="neutral">Mock Preferences</StatusBadge>
                <StatusBadge tone="info">Stage F5 Upcoming · /notifications &amp; /voice</StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-muted-foreground">
                <p>
                  Email notifications: <strong>{notificationPrefs.emailEnabled ? "On (Mock)" : "Off"}</strong> ·
                  SMS fallback: <strong>{notificationPrefs.smsFallbackEnabled ? "On" : "Off"}</strong> ·
                  WhatsApp: <strong>Disabled (Provider Unverified)</strong> · Quiet hours{" "}
                  {notificationPrefs.quietHoursStart}–{notificationPrefs.quietHoursEnd}.
                </p>
                <p className="flex items-start gap-2 rounded-lg bg-elevated p-2.5 text-[11px]">
                  <MicOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nsr-warning-text)]" aria-hidden="true" />
                  <span>{voiceStatus.statusMessage}</span>
                </p>
                <div className="pt-1 space-y-1.5">
                  <p className="font-semibold text-foreground">Recent Activity Log (Synthetic Demo):</p>
                  {syntheticActivity.map((act) => (
                    <p key={act.id} className="text-[11px]">
                      • <strong>{act.title}:</strong> {act.summary}
                    </p>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {topic === "privacy" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone={platformAcknowledged ? "success" : "warning"}>
                  {platformAcknowledged ? "Baseline Acknowledged" : "Review Pending"}
                </StatusBadge>
                <StatusBadge tone="info">Live F2-C · /onboarding/consent &amp; /settings/privacy</StatusBadge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/settings/privacy"
                  onClick={onClose}
                  className="inline-flex items-center rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-95"
                >
                  Open Privacy &amp; Data Rights
                </Link>
                <Link
                  href="/onboarding/consent"
                  onClick={onClose}
                  className="inline-flex items-center rounded-lg border border-border-interactive px-3 py-1.5 text-xs font-medium text-foreground hover:bg-elevated"
                >
                  Open Post-Auth Consent
                </Link>
              </div>
              <div className="space-y-2">
                {CONSENT_PLATFORM_BASELINES.map((b) => (
                  <div key={b.id} className="rounded-lg border border-border bg-surface p-3">
                    <p className="font-semibold text-foreground">{b.title}</p>
                    <p className="mt-0.5 text-muted-foreground">{b.summary}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                {CONSENT_CATALOG_ITEMS.map((item) => {
                  const rec = consents.find((c) => c.purpose === item.purpose);
                  return (
                    <div
                      key={item.purpose}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface/85 px-3 py-2"
                    >
                      <div>
                        <p className="font-medium text-foreground">{item.title}</p>
                        <p className="text-[11px] text-muted-foreground">{item.enablesSummary}</p>
                      </div>
                      <StatusBadge tone={rec?.granted ? "success" : "neutral"}>
                        {rec?.granted ? "Granted" : item.tier === "capability_gated" ? "Disabled (Unverified)" : "Inactive"}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {topic === "account" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="info">Live F2-C · /settings/account</StatusBadge>
                <StatusBadge tone="neutral">Stage 2 Backend · /settings/security</StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-muted-foreground">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <UserCog className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  <span>Account Preferences &amp; Security Honesty</span>
                </p>
                <p>
                  Profile editing, theme and language defaults, JSON preview export, and simulated
                  account deletion are live in{" "}
                  <Link
                    href="/settings/account"
                    onClick={onClose}
                    className="font-medium text-primary underline dark:text-accent"
                  >
                    Account Settings (/settings/account)
                  </Link>
                  . Password resets, OTP linking, and live account security require Stage 2 backend
                  integration.
                </p>
              </div>
            </>
          ) : null}

          {topic === "ai-advisor" || topic === "voice-ai" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="info">
                  Stage F5 Upcoming · {topic === "ai-advisor" ? "/advisor-ai" : "/voice"}
                </StatusBadge>
              </div>
              <div className="rounded-xl border border-border bg-surface p-4 space-y-2 text-muted-foreground">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Lock className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                  <span>
                    {topic === "ai-advisor"
                      ? "Unified Supervisor AI Advisor awaits Stage 7 / F5"
                      : voiceStatus.statusMessage}
                  </span>
                </p>
                <p>
                  In the meantime, you can try the isolated Voice/Text extraction preview inside{" "}
                  <Link href="/onboarding" className="font-medium text-primary underline dark:text-accent">
                    Guided Onboarding
                  </Link>
                  .
                </p>
              </div>
            </>
          ) : null}

          {topic === "education" ? (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge tone="neutral">Education &amp; FAQ Guide (UI-004)</StatusBadge>
              </div>
              <div className="space-y-2 text-muted-foreground">
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <BookOpen className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                    <span>Why NaviSuRe Separates Term Life from Health &amp; Job-Loss Cover</span>
                  </p>
                  <p className="mt-1">
                    Term life insurance protects dependents against the earner&apos;s death during
                    the policy term. It does not substitute for medical hospitalization cover or
                    involuntary unemployment insurance.
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <p className="font-semibold text-foreground">
                    Unknown vs. Explicitly Zero (₹0) Policy
                  </p>
                  <p className="mt-1">
                    NaviSuRe never converts an unknown employer sum assured or EMI into ₹0; uncertain
                    values stay flagged honestly so protection recommendations remain transparent.
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end border-t border-border pt-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
