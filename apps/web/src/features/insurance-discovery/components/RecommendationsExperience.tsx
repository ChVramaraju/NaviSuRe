"use client";

import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Scale,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SupportedLocale } from "@navisure/shared-config";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConversationalAssistantPanel } from "@/features/ai-assistant/components/ConversationalAssistantPanel";
import type { AssistantActionChip } from "@/features/ai-assistant/model/aiAssistantTypes";
import { generateNaviSuReAiReply } from "@/features/ai-assistant/services/navisureAiEngine";
import { submitLiveAdvisorTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { getNaviSureService } from "@/services/service-provider";
import { useHydratedDiscoveryContext } from "../hooks/useHydratedDiscoveryContext";
import { RECOMMENDATION_CHALLENGE_CATEGORIES } from "../model/insuranceDiscoverySchemas";
import type {
  HydratedDiscoveryContext,
  RecommendationChallengeCategory,
} from "../model/insuranceDiscoveryTypes";
import { useInsuranceDiscoveryStore } from "../store/useInsuranceDiscoveryStore";
import {
  formatDiscoveryCompactInr,
  formatDiscoveryInr,
  resolveDiscoveryAdapterOptions,
} from "../utils/formatDiscoveryDisplay";
import { D2ConsentGateCard } from "./D2ConsentGateCard";
import { DiscoveryHeroBanner } from "./DiscoveryHeroBanner";
import { EligibilityFilterAuditPanel } from "./EligibilityFilterAuditPanel";
import { RecommendationCandidateCard } from "./RecommendationCandidateCard";

export interface RecommendationsExperienceProps {
  serviceMode: "mock" | "live";
  hasLiveAuthSession?: boolean;
}

type MockOutcomeOverride = "hydrated" | "zero_budget" | "missing_age";

export function RecommendationsExperience({
  serviceMode,
  hasLiveAuthSession = false,
}: RecommendationsExperienceProps) {
  const { locale, m } = useAppMessages();
  const [clientAuthActive, setClientAuthActive] = useState(hasLiveAuthSession);

  useEffect(() => {
    if (serviceMode !== "live" || hasLiveAuthSession) return;
    let active = true;
    getNaviSureService()
      .getCurrentSession()
      .then((s) => {
        if (active && s) setClientAuthActive(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [serviceMode, hasLiveAuthSession]);

  const isAuthenticatedSession = serviceMode === "mock" ? true : hasLiveAuthSession || clientAuthActive;

  const {
    consents,
    consentGuards,
    context,
    gatedDiscovery,
  } = useHydratedDiscoveryContext({
    isAuthenticatedSession,
    forceAuthenticatedCustomer: true,
    serviceMode,
  });

  const router = useRouter();
  const {
    products,
    insurers,
    shortlistedProductIds,
    qaThreadsByProductId,
    challengeReceipts,
    capabilityFeedback,
    loadCatalog,
    toggleShortlistProduct,
    runSuitabilityEvaluation,
    askProductQuestion,
    submitChallenge,
  } = useInsuranceDiscoveryStore();

  const [mockOutcomeMode, setMockOutcomeMode] = useState<MockOutcomeOverride>("hydrated");
  const [challengeTargetProductId, setChallengeTargetProductId] = useState<string | null>(null);
  const [challengeCategory, setChallengeCategory] =
    useState<RecommendationChallengeCategory>("budget_mismatch");
  const [challengeNote, setChallengeNote] = useState("");
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [challengeBusy, setChallengeBusy] = useState(false);

  const adapterOptions = useMemo(
    () => resolveDiscoveryAdapterOptions(serviceMode),
    [serviceMode],
  );

  const effectiveContext: HydratedDiscoveryContext = useMemo(() => {
    if (serviceMode !== "mock" || mockOutcomeMode === "hydrated") {
      return context;
    }
    if (mockOutcomeMode === "zero_budget") {
      return {
        ...context,
        statedAnnualBudgetInr: 0,
        statedBudgetStatus: "zero",
        notices: [
          ...context.notices,
          "Preview outcome simulation: Annual budget set to Explicitly Zero (₹0) to demonstrate deterministic No-Match filtering.",
        ],
      };
    }
    return {
      ...context,
      profileSource: "insufficient_customer_profile",
      customerAge: null,
      missingRequiredFields: ["customer_age"],
      notices: [
        ...context.notices,
        "Preview outcome simulation: Customer entry age set to Missing / Unknown to demonstrate honest Insufficient Information handling.",
      ],
    };
  }, [context, mockOutcomeMode, serviceMode]);

  useEffect(() => {
    if (serviceMode === "live" && capabilityFeedback.catalog.status === "idle") {
      void loadCatalog(adapterOptions);
      return;
    }
    if (!consentGuards.personalizedRecommendationsAllowed) return;
    if (serviceMode === "live" && capabilityFeedback.catalog.status === "loading") return;
    void runSuitabilityEvaluation({
      context: effectiveContext,
      consents,
      options: adapterOptions,
    });
  }, [
    serviceMode,
    capabilityFeedback.catalog.status,
    loadCatalog,
    consentGuards.personalizedRecommendationsAllowed,
    effectiveContext,
    consents,
    adapterOptions,
    runSuitabilityEvaluation,
  ]);

  const activeRun = gatedDiscovery.run;
  const recommendationsFeedback = capabilityFeedback.recommendations;

  const handleAssistantAction = (action: AssistantActionChip) => {
    if (action.type === "open_dossier" && action.productId) {
      router.push(`/products?plan=${action.productId}`);
      return;
    }
    if (action.type === "shortlist_plan" && action.productId) {
      if (!shortlistedProductIds.includes(action.productId)) {
        toggleShortlistProduct(action.productId);
      }
      return;
    }
    if (action.type === "remove_shortlist" && action.productId) {
      if (shortlistedProductIds.includes(action.productId)) {
        toggleShortlistProduct(action.productId);
      }
      return;
    }
    if (action.type === "open_compare") {
      router.push("/compare");
      return;
    }
    if (action.type === "open_policylens") {
      router.push(
        action.analysisId ? `/policy-lens/${action.analysisId}` : "/policy-lens",
      );
    }
  };

  const liveConvIdRef = useRef<string | null>(null);

  const handleNaviSuReAiTurn = async (
    question: string,
    inputMode: "text" | "voice",
    spokenLocale?: SupportedLocale,
  ) => {
    if (serviceMode !== "mock") {
      try {
        const res = await submitLiveAdvisorTurn({
          message: question,
          locale,
          inputMode,
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale,
          scope: "customer_advisor",
          conversationId: liveConvIdRef.current,
        });
        if (res.conversationId) {
          liveConvIdRef.current = res.conversationId;
        }
        return {
          messageId: res.checkpointId || `live-navisure-${Date.now()}`,
          role: "assistant" as const,
          content: res.assistantReply || "No response received from NaviSuRe AI.",
          inputMode,
          responseLocale: res.responseLocale,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      } catch (err) {
        return {
          messageId: `live-navisure-err-${Date.now()}`,
          role: "assistant" as const,
          content:
            err instanceof Error
              ? err.message
              : "Unable to reach NaviSuRe live AI advisor. Ensure `ai_advisory` consent is granted.",
          inputMode,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      }
    }

    return generateNaviSuReAiReply({
      question,
      inputMode,
      evaluationRun: activeRun,
      products,
      shortlistedIds: shortlistedProductIds,
      context: effectiveContext,
    });
  };

  const handleChallengeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRun) return;
    setChallengeError(null);
    setChallengeBusy(true);
    const receipt = await submitChallenge({
      runId: activeRun.runId,
      productId: challengeTargetProductId ?? undefined,
      reasonCategory: challengeCategory,
      note: challengeNote,
      options: adapterOptions,
    });
    setChallengeBusy(false);
    if (!receipt) {
      setChallengeError(
        useInsuranceDiscoveryStore.getState().capabilityFeedback.challenge.message ??
          "Please describe the assumption or concern (at least 8 characters).",
      );
      return;
    }
    setChallengeNote("");
    setChallengeTargetProductId(null);
  };

  return (
    <div className="space-y-6 pb-12" data-testid="recommendations-experience">
      {/* Editorial Hero Banner */}
      <DiscoveryHeroBanner
        badgeLabel={locale === "en" ? "PROD-004 · Find My Insurance" : m.discovery.navRecommendations}
        title={locale === "en" ? "Explainable Suitability Built on Deterministic Rules" : m.discovery.recommendationsTitle}
        description="Deterministic eligibility and suitability hard filters inspect your hydrated F4 onboarding profile and F3 protection gap BEFORE ranking — explaining every fit factor, trade-off, exclusion, and unverified assumption transparently."
        imageSrc="/branding/discovery/hero-recommendations-compass.jpg"
        imageAlt="Brushed-gold compass and lighthouse casting a guiding beam across stepping stones toward family security"
        asideBadge={
          <StatusBadge tone={consentGuards.suitabilityGranted ? "success" : "warning"}>
            {consentGuards.suitabilityGranted
              ? "Suitability Consent Active"
              : "Suitability Consent Paused"}
          </StatusBadge>
        }
        actions={
          <>
            <Button
              type="button"
              size="sm"
              disabled={!consentGuards.personalizedRecommendationsAllowed || recommendationsFeedback.status === "loading"}
              data-testid="run-recommendations-btn"
              onClick={() =>
                void runSuitabilityEvaluation({
                  context: effectiveContext,
                  consents,
                  options: adapterOptions,
                })
              }
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Re-Evaluate Eligibility</span>
            </Button>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2 text-xs font-semibold text-foreground hover:bg-card"
            >
              <span>
                {serviceMode === "live"
                  ? (() => {
                      const stagedCount = insurers.reduce(
                        (sum, ins) => sum + (ins.underReviewProductCount ?? 0),
                        0,
                      );
                      return products.length === 0 && stagedCount > 0
                        ? `Inspect Live Catalogue (0 Live · ${stagedCount} Under Review)`
                        : `Inspect Live Catalogue (${products.length})`;
                    })()
                  : "Inspect All 14 Catalogue Plans"}
              </span>
            </Link>
            <Link
              href="/compare"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2 text-xs font-semibold text-foreground hover:bg-card"
            >
              <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>Compare ({shortlistedProductIds.length})</span>
            </Link>
          </>
        }
      />

      {/* D2 Option A Consent Gate (Enforced BEFORE evaluation) */}
      <D2ConsentGateCard
        title="Manage Suitability & AI Advisory Consents (D2 Option A)"
        description="Personalized recommendation matching requires 'Personalized Insurance Eligibility & Suitability Matching'. AI-generated plan rationales and interactive per-plan Q&A independently require 'Unified Conversational AI Explanations' (ai_advisory)."
        requiredPurposes={["insurance_suitability_matching", "ai_advisory"]}
        serviceMode={serviceMode}
        testId="recommendations-consent-gate"
      />

      {/* Hydrated Customer Requirements & Boundary Summary */}
      <section
        aria-label="Hydrated customer requirements summary"
        data-testid="recommendations-hydrated-context"
        className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-medium text-foreground">
              Hydrated Customer Profile &amp; F3 Protection Inputs
            </h2>
            <p className="text-xs text-muted-foreground">
              Reused directly from Guided Onboarding, Account Settings, and Financial Needs Analysis
              (zero duplicate forms).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge
              tone={
                effectiveContext.profileSource === "f3_synthetic_baseline"
                  ? "warning"
                  : effectiveContext.profileSource === "insufficient_customer_profile"
                    ? "error"
                    : "success"
              }
            >
              {effectiveContext.profileSource === "f3_synthetic_baseline"
                ? "Synthetic Baseline (syn-profile-001)"
                : effectiveContext.profileSource === "insufficient_customer_profile"
                  ? "Missing Core Input"
                  : "Session Confirmed + F3"}
            </StatusBadge>
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-1 font-semibold text-primary underline dark:text-accent"
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Profile</span>
            </Link>
            <Link
              href="/needs-analysis"
              className="inline-flex items-center gap-1 font-semibold text-primary underline dark:text-accent"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Needs Analysis</span>
            </Link>
          </div>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
            <dt className="text-muted-foreground">Entry Age</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {effectiveContext.customerAge !== null
                ? `${effectiveContext.customerAge} yrs`
                : "Missing / Unknown"}
            </dd>
          </div>
          <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
            <dt className="text-muted-foreground">Protection Gap (F3)</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {formatDiscoveryCompactInr(effectiveContext.targetCoverGapInr)}
            </dd>
          </div>
          <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
            <dt className="text-muted-foreground">Policy Horizon</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {effectiveContext.preferredHorizonYears !== null
                ? `${effectiveContext.preferredHorizonYears} years`
                : "Missing / Unknown"}
            </dd>
          </div>
          <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
            <dt className="text-muted-foreground">Stated Annual Budget</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {effectiveContext.statedBudgetStatus === "zero"
                ? "Explicitly Zero (₹0)"
                : effectiveContext.statedAnnualBudgetInr !== null
                  ? `${formatDiscoveryInr(effectiveContext.statedAnnualBudgetInr)}/yr`
                  : "Unknown / Not Provided"}
            </dd>
          </div>
          <div className="rounded-xl border border-border/75 bg-surface/85 p-3">
            <dt className="text-muted-foreground">Employer Cover Flag</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {effectiveContext.hasExistingEmployerGroupCover === true
                ? "Held (Non-Portable Caution)"
                : effectiveContext.hasExistingEmployerGroupCover === false
                  ? "None"
                  : "Unknown"}
            </dd>
          </div>
        </dl>

        {/* Honest Local Preview Outcome Switcher */}
        {serviceMode === "mock" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs">
            <span className="font-medium text-muted-foreground">
              Local Preview Boundary Tester (Verify all 3 deterministic outcomes without overwriting
              saved F3 data):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["hydrated", "Default Session Profile"],
                  ["zero_budget", "Simulate ₹0 Budget (No Match)"],
                  ["missing_age", "Simulate Missing Age (Insufficient)"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  data-testid={`rec-sim-${key}`}
                  onClick={() => setMockOutcomeMode(key)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    mockOutcomeMode === key
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* NaviSuRe AI — Conversational & Voice Personal Insurance Guide */}
      <ConversationalAssistantPanel
        persona="navisure_ai"
        title="NaviSuRe AI — Your Personal Insurance Guide"
        subtitle="Ask multi-turn questions about your hydrated budget, cover gap, pure term vs savings trade-offs, insurer integration readiness, or shortlist actions. Speak or type naturally."
        welcomeSummary="I inspect your deterministic hard-filtered suitability results, hydrated F3 protection gap, and synthetic insurer metadata without altering any arithmetic."
        contextBadgeLabel={
          effectiveContext.profileSource === "onboarding_and_f3"
            ? "Hydrated F4 + F3 Profile"
            : "Customer Context"
        }
        suggestedQuestions={[
          "My annual income is ₹8 lakh — how much term cover should I consider?",
          "Show me the best pure term options for my family budget",
          "What lower-premium options keep cover realistic for my family?",
          "Compare HDFC Life vs LIC of India plans here",
          "Shortlist top 2 suitable options for my family",
        ]}
        sampleVoicePhrase="Compare pure term options within my annual budget"
        consentAllowed={consentGuards.aiExplanationsAndQaAllowed}
        consentBlockedReason={
          consentGuards.blockedReasons[0] ??
          "NaviSuRe AI conversational explanations require active AI Advisory Consent under Privacy & Consent."
        }
        serviceMode={serviceMode}
        onSubmitTurn={handleNaviSuReAiTurn}
        onExecuteAction={handleAssistantAction}
        testIdPrefix="navisure-ai"
      />

      {/* Live Error State (Zero Mock Fallback) */}
      {recommendationsFeedback.status === "error" ? (
        <div
          role="alert"
          data-testid="recommendations-live-error"
          className="flex items-start gap-2.5 rounded-2xl border border-border-interactive bg-[var(--nsr-error-bg)] p-4 text-xs text-[var(--nsr-error-text)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{recommendationsFeedback.message}</span>
        </div>
      ) : null}

      {/* Paused when suitability consent is NOT granted */}
      {!consentGuards.personalizedRecommendationsAllowed ? (
        <div
          data-testid="recommendations-consent-paused-notice"
          className="rounded-2xl border border-dashed border-border-interactive bg-card/85 p-6 text-center space-y-2"
        >
          <h3 className="font-display text-lg font-medium text-foreground">
            Personalized Recommendations Paused Pending Suitability Consent
          </h3>
          <p className="mx-auto max-w-xl text-xs text-muted-foreground">
            NaviSuRe never runs suitability matching behind your back. Grant{" "}
            <strong>Personalized Insurance Eligibility &amp; Suitability Matching</strong> above
            to execute deterministic eligibility rules and view transparent recommendations, or
            continue browsing the{" "}
            <Link href="/products" className="font-semibold underline">
              anonymous product catalogue
            </Link>
            .
          </p>
        </div>
      ) : activeRun ? (
        <>
          {/* Insufficient Information State */}
          {activeRun.outcomeState === "insufficient_information" ? (
            <section
              data-testid="recommendations-insufficient-state"
              className="rounded-2xl border border-[var(--nsr-warning-border)]/50 bg-[var(--nsr-warning-bg)]/45 p-5 space-y-3 text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertCircle
                  className="h-5 w-5 text-[var(--nsr-warning-text)]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl font-medium text-foreground">
                  Insufficient Information to Run Deterministic Eligibility Filter
                </h2>
              </div>
              <p className="text-muted-foreground">
                Required age, F3 protection gap, or tenure horizon values are Unknown / Missing.
                NaviSuRe preserves unknown fields honestly instead of fabricating a zero substitute.
              </p>
              <ul className="space-y-1 text-foreground">
                {activeRun.missingInformationReasons.map((reason, idx) => (
                  <li key={idx}>• {reason}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/onboarding"
                  className="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground"
                >
                  Complete Onboarding Details
                </Link>
                <Link
                  href="/needs-analysis"
                  className="rounded-xl border border-border-interactive bg-card px-4 py-2 font-semibold text-foreground"
                >
                  Review Needs Analysis
                </Link>
              </div>
            </section>
          ) : null}

          {/* Deterministic Eligibility Hard-Filter Panel (Always Visible Before Ranking) */}
          <EligibilityFilterAuditPanel
            hardFilterAudit={activeRun.hardFilterAudit}
            nonRecommendedSummary={activeRun.nonRecommendedSummary}
            underwritingCaveat={activeRun.underwritingCaveat}
          />

          {/* No Match Found State */}
          {activeRun.outcomeState === "no_match" ? (
            <section
              data-testid="recommendations-nomatch-state"
              className="rounded-2xl border border-border-interactive bg-card/95 p-6 space-y-3 text-xs"
            >
              <h2 className="font-display text-xl font-medium text-foreground">
                No Catalogue Plans Passed All Deterministic Criteria
              </h2>
              <p className="max-w-2xl leading-relaxed text-muted-foreground">
                {activeRun.missingInformationReasons[0] ??
                  "None of the synthetic catalogue plans satisfied all age, sum assured, tenure horizon, and budget rules simultaneously."}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/needs-analysis/scenarios"
                  className="rounded-xl bg-primary px-4 py-2 font-semibold text-primary-foreground"
                >
                  Explore Affordability Scenarios
                </Link>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setChallengeTargetProductId("all")}
                >
                  Submit Challenge / Review Note
                </Button>
              </div>
            </section>
          ) : null}

          {/* Ranked Recommendations List (Primary + Alternative Suitable Plans) */}
          {activeRun.outcomeState === "matched" && activeRun.recommendations.length > 0 ? (
            <section
              aria-label="Ranked suitable product recommendations"
              data-testid="recommendations-matched-list"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-medium text-foreground">
                    Suitable Plans Ranked After Deterministic Gate (
                    {activeRun.recommendations.length})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {activeRun.isLocalPreviewSimulation
                      ? "Simulated in Local Preview using documented rules and mock AI explanation templates."
                      : `Verified deterministic run (${activeRun.engineVersion}).`}
                  </p>
                </div>
                <StatusBadge tone="neutral">
                  Engine {activeRun.engineVersion}
                </StatusBadge>
              </div>

              <div className="space-y-4">
                {activeRun.recommendations.map((candidate, index) => (
                  <RecommendationCandidateCard
                    key={candidate.product.productId}
                    candidate={candidate}
                    isPrimaryRecommendation={index === 0}
                    aiAdvisoryGranted={consentGuards.aiExplanationsAndQaAllowed}
                    serviceMode={serviceMode}
                    qaTurns={qaThreadsByProductId[candidate.product.productId] ?? []}
                    isShortlisted={shortlistedProductIds.includes(candidate.product.productId)}
                    shortlistCount={shortlistedProductIds.length}
                    onToggleShortlist={(id) => void toggleShortlistProduct(id)}
                    onAskQuestion={async (productId, question) => {
                      await askProductQuestion({
                        productId,
                        question,
                        consents,
                        isAuthenticatedSession,
                        options: adapterOptions,
                      });
                    }}
                    onOpenChallenge={(productId) => {
                      setChallengeTargetProductId(productId);
                      setChallengeError(null);
                    }}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Challenge Receipt Log */}
          {challengeReceipts.length > 0 ? (
            <section
              aria-label="Submitted recommendation challenges"
              data-testid="challenge-receipts-section"
              className="rounded-2xl border border-border bg-card/90 p-4 space-y-2 text-xs"
            >
              <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2
                  className="h-4 w-4 text-[var(--nsr-success-text)]"
                  aria-hidden="true"
                />
                <span>Logged Challenge &amp; Review Requests ({challengeReceipts.length})</span>
              </h3>
              <ul className="space-y-1.5">
                {challengeReceipts.map((receipt) => (
                  <li
                    key={receipt.challengeId}
                    className="rounded-xl border border-border/75 bg-surface/85 p-3 text-muted-foreground"
                  >
                    <p className="font-semibold text-foreground">
                      {receipt.reasonCategory.replaceAll("_", " ")} ·{" "}
                      <span className="font-normal text-muted-foreground">{receipt.status}</span>
                    </p>
                    <p className="mt-0.5">{receipt.note}</p>
                    <p className="mt-1 text-[11px]">{receipt.message}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {/* Challenge Recommendation Dialog */}
      {challengeTargetProductId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="challenge-modal-title"
          data-testid="recommendation-challenge-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
            onClick={() => setChallengeTargetProductId(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleChallengeSubmit}
            className="relative z-10 w-full max-w-lg rounded-3xl border border-border-interactive bg-card p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="challenge-modal-title" className="font-display text-xl font-medium text-foreground">
                  Challenge Recommendation Assumption
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Flag why an exclusion, budget assumption, or ranking doesn&apos;t reflect your
                  household reality.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close challenge dialog"
                onClick={() => setChallengeTargetProductId(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-surface text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label
                  htmlFor="challenge-category"
                  className="mb-1 block font-semibold text-foreground"
                >
                  Primary Concern
                </label>
                <select
                  id="challenge-category"
                  data-testid="challenge-category-select"
                  value={challengeCategory}
                  onChange={(e) =>
                    setChallengeCategory(e.target.value as RecommendationChallengeCategory)
                  }
                  className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
                >
                  {RECOMMENDATION_CHALLENGE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="challenge-note" className="mb-1 block font-semibold text-foreground">
                  Explanation or Updated Circumstance
                </label>
                <textarea
                  id="challenge-note"
                  data-testid="challenge-note-input"
                  rows={4}
                  value={challengeNote}
                  onChange={(e) => setChallengeNote(e.target.value)}
                  placeholder="Describe why this recommendation needs adjustment (at least 8 characters)..."
                  className="w-full rounded-xl border border-border-interactive bg-surface p-3 text-foreground placeholder:text-muted-foreground"
                />
              </div>

              {challengeError ? (
                <p className="text-xs font-medium text-[var(--nsr-error-text)]">{challengeError}</p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setChallengeTargetProductId(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={challengeBusy}
                data-testid="submit-challenge-btn"
              >
                {challengeBusy ? "Recording..." : "Submit Challenge"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
