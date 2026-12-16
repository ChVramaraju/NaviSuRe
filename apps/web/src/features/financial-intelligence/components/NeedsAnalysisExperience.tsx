"use client";

import { Activity, ArrowLeft, ArrowRight, Scale, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { SettingsHeroSparkleLayer } from "@/features/customer/components/settings/SettingsHeroSparkleLayer";
import { useHydratedFinancialContext } from "../hooks/useHydratedFinancialContext";
import { useFinancialIntelligenceStore } from "../store/useFinancialIntelligenceStore";
import { resolveFinancialAdapterOptions } from "../utils/formatFinancialDisplay";
import { AssetsLiabilitiesBridgeCard } from "./needs/AssetsLiabilitiesBridgeCard";
import { AssumptionsMethodologyPanel } from "./needs/AssumptionsMethodologyPanel";
import { CalculationHistoryPanel } from "./needs/CalculationHistoryPanel";
import { HlvVsNeedsComparisonHero } from "./needs/HlvVsNeedsComparisonHero";
import { MissingDataAndConsentCard } from "./needs/MissingDataAndConsentCard";

interface NeedsAnalysisExperienceProps {
  serviceMode: "mock" | "live";
}

export function NeedsAnalysisExperience({
  serviceMode,
}: NeedsAnalysisExperienceProps) {
  const { locale, m } = useAppMessages();
  const { draft, consents, consentGuard, gatedResults } =
    useHydratedFinancialContext(serviceMode);

  const supplementalInputs = useFinancialIntelligenceStore(
    (s) => s.supplementalInputs,
  );
  const assumptions = useFinancialIntelligenceStore((s) => s.assumptions);
  const selectedHistoryRunId = useFinancialIntelligenceStore(
    (s) => s.selectedHistoryRunId,
  );
  const staleRunReason = useFinancialIntelligenceStore((s) => s.staleRunReason);
  const needsFeedback = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.needsAnalysis,
  );
  const historyFeedback = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.history,
  );

  const updateSupplementalInputs = useFinancialIntelligenceStore(
    (s) => s.updateSupplementalInputs,
  );
  const updateAssumptions = useFinancialIntelligenceStore(
    (s) => s.updateAssumptions,
  );
  const selectHistoryRun = useFinancialIntelligenceStore(
    (s) => s.selectHistoryRun,
  );
  const runNeedsAnalysis = useFinancialIntelligenceStore(
    (s) => s.runNeedsAnalysis,
  );
  const loadCalculationHistory = useFinancialIntelligenceStore(
    (s) => s.loadCalculationHistory,
  );

  const adapterOptions = useMemo(
    () => resolveFinancialAdapterOptions(serviceMode),
    [serviceMode],
  );

  const hasCoreCustomerInputs =
    draft.reusedFromF4AndF2C.ageYears.status === "known" ||
    draft.reusedFromF4AndF2C.monthlyIncomeInr.status === "known" ||
    draft.reusedFromF4AndF2C.monthlyHouseholdExpensesInr.status === "known";

  useEffect(() => {
    if (!consentGuard.allowed) {
      return;
    }
    if (
      gatedResults.runHistory.length === 0 &&
      historyFeedback.status === "idle"
    ) {
      void loadCalculationHistory(consents, adapterOptions);
      return;
    }
    if (
      !gatedResults.activeRun &&
      needsFeedback.status === "idle" &&
      (serviceMode === "mock" || (historyFeedback.status !== "loading" && hasCoreCustomerInputs))
    ) {
      void runNeedsAnalysis(draft, consents, adapterOptions);
    }
  }, [
    consentGuard.allowed,
    gatedResults.activeRun,
    gatedResults.runHistory.length,
    needsFeedback.status,
    historyFeedback.status,
    hasCoreCustomerInputs,
    serviceMode,
    draft,
    consents,
    runNeedsAnalysis,
    loadCalculationHistory,
    adapterOptions,
  ]);

  const handleRunCalculation = async () => {
    await runNeedsAnalysis(draft, consents, adapterOptions);
  };

  const handleRefreshHistory = async () => {
    await loadCalculationHistory(consents, adapterOptions);
  };

  return (
    <div className="space-y-6" data-testid="needs-analysis-experience">
      {/* Masthead Card aligned with F2-B Dashboard / F2-C Settings visual bar */}
      <section
        aria-labelledby="needs-masthead-title"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/95 p-5 shadow-sm sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 sm:block"
        >
          <Image
            src="/branding/dashboard/explore-financial-health.jpg"
            alt=""
            fill
            sizes="(min-width: 1024px) 36vw, 45vw"
            className="object-cover object-center opacity-55 dark:opacity-38"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-card via-card/85 to-transparent" />
        </div>

        <SettingsHeroSparkleLayer kind="account" />

        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard"
              data-testid="needs-back-dashboard-link"
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border-interactive bg-surface/90 px-3 text-[11px] font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>{m.workspace.dashboard}</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/45 bg-accent/15 px-3 py-1 text-[11px] font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              {m.financial.navNeeds}
            </span>
          </div>

          <h1
            id="needs-masthead-title"
            className="font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            {locale === "en" ? "Financial Needs & Protection Gap" : m.financial.needsTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Inspect how Human Life Value (HLV) and the Needs Approach size your family&apos;s protection gap without double-counting loans, expenses, or illiquid real estate.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/needs-analysis/scenarios"
              data-testid="needs-to-scenarios-link"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.dashboard.snapshot.compareScenarios}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/future-shield"
              data-testid="needs-to-futureshield-link"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border-interactive bg-surface/90 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <Activity className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{m.financial.navFutureShield}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Consent Gate, Onboarding Reuse & Supplemental Drawer */}
      <MissingDataAndConsentCard
        draft={draft}
        supplementalInputs={supplementalInputs}
        onUpdateSupplemental={updateSupplementalInputs}
      />

      {/* Active Deterministic Snapshot (Consent Gated) */}
      {consentGuard.allowed ? (
        gatedResults.activeRun ? (
          <>
            <HlvVsNeedsComparisonHero
              run={gatedResults.activeRun}
              staleRunReason={staleRunReason}
            />
            <AssetsLiabilitiesBridgeCard
              run={gatedResults.activeRun}
              illiquidPropertyContextInr={draft.illiquidPropertyContextInr}
              includeEmployerGroupCover={assumptions.includeEmployerGroupCover}
            />
          </>
        ) : (
          <section
            data-testid="needs-loading-or-empty-card"
            className="rounded-2xl border border-border-interactive/60 bg-card/95 p-6 text-center text-sm text-muted-foreground"
          >
            {needsFeedback.status === "loading" || historyFeedback.status === "loading" ? (
              "Loading deterministic financial analysis snapshot..."
            ) : serviceMode === "live" && !hasCoreCustomerInputs ? (
              <div className="space-y-3">
                <p className="font-medium text-foreground">
                  No customer onboarding or calculation data saved yet.
                </p>
                <p className="mx-auto max-w-xl text-xs text-muted-foreground">
                  NaviSuRe will not substitute synthetic profiles (e.g., Aarav Sharma) in Live Mode. Complete Guided Onboarding so the Python engine calculates HLV, Needs Approach, and protection gap from your real details.
                </p>
                <Link
                  href="/onboarding"
                  data-testid="needs-complete-onboarding-cta"
                  className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                >
                  Complete Guided Onboarding
                </Link>
              </div>
            ) : (
              needsFeedback.message ??
              "Run your Financial Needs Analysis snapshot below to view HLV and Needs breakdown."
            )}
          </section>
        )
      ) : null}

      {/* Assumptions, Boundary Confirmation & Run Refresh */}
      <AssumptionsMethodologyPanel
        assumptions={assumptions}
        activeRun={gatedResults.activeRun}
        feedback={needsFeedback}
        consentAllowed={consentGuard.allowed}
        onUpdateAssumptions={updateAssumptions}
        onRunCalculation={handleRunCalculation}
      />

      {/* Run History Timeline */}
      <CalculationHistoryPanel
        runs={gatedResults.runHistory}
        selectedRunId={selectedHistoryRunId ?? gatedResults.activeRun?.runId ?? null}
        feedback={historyFeedback}
        consentAllowed={consentGuard.allowed}
        onSelectRun={selectHistoryRun}
        onRefreshHistory={handleRefreshHistory}
      />
    </div>
  );
}
