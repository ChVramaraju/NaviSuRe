"use client";

import { Activity, ArrowLeft, Lock, Scale } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { SettingsHeroSparkleLayer } from "@/features/customer/components/settings/SettingsHeroSparkleLayer";
import { useHydratedFinancialContext } from "../hooks/useHydratedFinancialContext";
import type {
  EngineFieldStatus,
  ScenarioComparisonRequest,
  ScenarioCoverageFocus,
} from "../model/financialIntelligenceTypes";
import { useFinancialIntelligenceStore } from "../store/useFinancialIntelligenceStore";
import { resolveFinancialAdapterOptions } from "../utils/formatFinancialDisplay";
import { BudgetAffordabilityHeader } from "./scenarios/BudgetAffordabilityHeader";
import { CoverageVsPremiumChartCard } from "./scenarios/CoverageVsPremiumChartCard";
import { PolicyTenureComparisonTable } from "./scenarios/PolicyTenureComparisonTable";
import { SavedScenariosComparisonDrawer } from "./scenarios/SavedScenariosComparisonDrawer";

interface ScenariosAffordabilityExperienceProps {
  serviceMode: "mock" | "live";
}

export function ScenariosAffordabilityExperience({
  serviceMode,
}: ScenariosAffordabilityExperienceProps) {
  const { locale, m } = useAppMessages();
  const { draft, consents, consentGuard, gatedResults } =
    useHydratedFinancialContext(serviceMode);

  const assumptions = useFinancialIntelligenceStore((s) => s.assumptions);
  const scenariosFeedback = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.scenarios,
  );
  const historyFeedback = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.history,
  );
  const loadCalculationHistory = useFinancialIntelligenceStore(
    (s) => s.loadCalculationHistory,
  );
  const loadScenarioHistory = useFinancialIntelligenceStore(
    (s) => s.loadScenarioHistory,
  );
  const runScenarioComparison = useFinancialIntelligenceStore(
    (s) => s.runScenarioComparison,
  );
  const saveCurrentComparison = useFinancialIntelligenceStore(
    (s) => s.saveCurrentComparison,
  );
  const removeSavedComparison = useFinancialIntelligenceStore(
    (s) => s.removeSavedComparison,
  );

  const [budgetStatus, setBudgetStatus] = useState<EngineFieldStatus>(
    draft.supplemental.annualPremiumBudget.status,
  );
  const [budgetValueInr, setBudgetValueInr] = useState<number | null>(
    draft.supplemental.annualPremiumBudget.value,
  );
  const [selectedTenures, setSelectedTenures] = useState<number[]>([15, 20, 28, 35]);
  const [coverageFocus, setCoverageFocus] =
    useState<ScenarioCoverageFocus>("balanced_needs");

  const adapterOptions = useMemo(
    () => resolveFinancialAdapterOptions(serviceMode),
    [serviceMode],
  );

  const customerAgeYears =
    draft.reusedFromF4AndF2C.ageYears.status === "known"
      ? draft.reusedFromF4AndF2C.ageYears.value ?? undefined
      : undefined;
  const baselineRequiredCoverInr = gatedResults.activeRun?.netRequiredCoverInr;
  const baselineGapInr = gatedResults.activeRun?.protectionGapInr;

  useEffect(() => {
    if (!consentGuard.allowed) {
      return;
    }
    if (serviceMode === "live" && !gatedResults.activeRun && historyFeedback.status === "idle") {
      void loadCalculationHistory(consents, adapterOptions);
      void loadScenarioHistory(consents, adapterOptions);
      return;
    }
    if (
      !gatedResults.latestComparison &&
      scenariosFeedback.status === "idle" &&
      (serviceMode === "mock" ||
        (baselineRequiredCoverInr !== undefined && customerAgeYears !== undefined))
    ) {
      void runScenarioComparison(
        {
          runId: gatedResults.activeRun?.runId,
          baselineRequiredCoverInr,
          baselineGapInr,
          customerAgeYears,
          annualPremiumBudget: {
            value:
              budgetStatus === "known"
                ? budgetValueInr
                : budgetStatus === "zero"
                  ? 0
                  : null,
            status: budgetStatus,
          },
          tenuresYears: selectedTenures,
          assumptionProfile: assumptions.assumptionProfile,
          coverageFocus,
        },
        consents,
        adapterOptions,
      );
    }
  }, [
    consentGuard.allowed,
    serviceMode,
    gatedResults.activeRun,
    gatedResults.latestComparison,
    historyFeedback.status,
    scenariosFeedback.status,
    baselineRequiredCoverInr,
    baselineGapInr,
    customerAgeYears,
    budgetStatus,
    budgetValueInr,
    selectedTenures,
    assumptions.assumptionProfile,
    coverageFocus,
    consents,
    loadCalculationHistory,
    loadScenarioHistory,
    runScenarioComparison,
    adapterOptions,
  ]);

  const handleToggleTenure = (tenure: number) => {
    setSelectedTenures((prev) =>
      prev.includes(tenure)
        ? prev.filter((item) => item !== tenure)
        : [...prev, tenure].sort((a, b) => a - b),
    );
  };

  const handleCompare = async (request: ScenarioComparisonRequest) => {
    await runScenarioComparison(
      {
        ...request,
        baselineRequiredCoverInr: request.baselineRequiredCoverInr ?? baselineRequiredCoverInr,
        baselineGapInr: request.baselineGapInr ?? baselineGapInr,
        customerAgeYears: request.customerAgeYears ?? customerAgeYears,
      },
      consents,
      adapterOptions,
    );
  };

  return (
    <div className="space-y-6" data-testid="scenarios-affordability-experience">
      {/* Masthead */}
      <section
        aria-labelledby="scenarios-masthead-title"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/95 p-5 shadow-sm sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 sm:block"
        >
          <Image
            src="/branding/settings/account-compass.jpg"
            alt=""
            fill
            sizes="(min-width: 1024px) 36vw, 45vw"
            className="object-cover object-center opacity-50 dark:opacity-35"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-card via-card/85 to-transparent" />
        </div>

        <SettingsHeroSparkleLayer kind="consent" />

        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/needs-analysis"
              data-testid="scenarios-back-needs-link"
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border-interactive bg-surface/90 px-3 text-[11px] font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>{m.financial.navNeeds}</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/45 bg-accent/15 px-3 py-1 text-[11px] font-semibold text-foreground">
              <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              {m.financial.navScenarios}
            </span>
          </div>

          <h1
            id="scenarios-masthead-title"
            className="font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            {locale === "en" ? "Scenarios & Premium Affordability" : m.financial.scenariosTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Weigh policy tenures, residual protection gaps, and stated budget fit side-by-side before ever approaching an insurer product selector.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/future-shield"
              data-testid="scenarios-to-futureshield-link"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.financial.navFutureShield}</span>
            </Link>
            <Link
              href="/dashboard"
              data-testid="scenarios-back-dashboard-link"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border-interactive bg-surface/90 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <span>{m.workspace.backToDashboard}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Consent Gate Notice */}
      {!consentGuard.allowed ? (
        <section
          role="alert"
          data-testid="scenarios-consent-paused-banner"
          className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-5 text-xs sm:text-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  Scenario Comparison Paused Without Financial Analysis Consent
                </p>
                <p className="text-muted-foreground">{consentGuard.message}</p>
              </div>
            </div>
            <Link
              href="/settings/privacy"
              data-testid="scenarios-consent-recovery-link"
              className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Restore in Privacy Settings
            </Link>
          </div>
        </section>
      ) : serviceMode === "live" &&
        (baselineRequiredCoverInr === undefined || customerAgeYears === undefined) ? (
        <section
          data-testid="scenarios-missing-baseline-banner"
          className="rounded-2xl border border-border-interactive/60 bg-card/95 p-5 text-xs sm:text-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                Baseline Needs Analysis &amp; Entry Age Required
              </p>
              <p className="text-muted-foreground">
                Scenario comparisons calculate against your actual protection gap and entry age — never hardcoded ₹1.50 Cr / age 34 assumptions. Complete Guided Onboarding and run Needs Analysis first.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link
                href="/onboarding"
                className="inline-flex h-9 items-center rounded-full border border-border-interactive bg-surface px-3.5 text-xs font-semibold text-foreground hover:bg-elevated"
              >
                Onboarding
              </Link>
              <Link
                href="/needs-analysis"
                className="inline-flex h-9 items-center rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                Run Needs Analysis
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Controls */}
      <BudgetAffordabilityHeader
        baselineRunId={gatedResults.activeRun?.runId ?? null}
        budgetStatus={budgetStatus}
        budgetValueInr={budgetValueInr}
        selectedTenures={selectedTenures}
        coverageFocus={coverageFocus}
        assumptionProfile={assumptions.assumptionProfile}
        feedback={scenariosFeedback}
        consentAllowed={consentGuard.allowed}
        canSaveCurrent={Boolean(gatedResults.latestComparison)}
        onChangeBudget={({ status, value }) => {
          setBudgetStatus(status);
          setBudgetValueInr(value);
        }}
        onToggleTenure={handleToggleTenure}
        onChangeCoverageFocus={setCoverageFocus}
        onCompare={handleCompare}
        onSaveSnapshot={(label) => saveCurrentComparison(label)}
      />

      {/* Chart & Matrix (Consent Gated) */}
      {consentGuard.allowed && gatedResults.latestComparison ? (
        <>
          <CoverageVsPremiumChartCard
            comparison={gatedResults.latestComparison}
            activeRunId={gatedResults.activeRun?.runId ?? null}
          />
          <PolicyTenureComparisonTable
            options={gatedResults.latestComparison.options}
          />
        </>
      ) : null}

      {/* Saved Snapshots */}
      <SavedScenariosComparisonDrawer
        savedComparisons={gatedResults.savedComparisons}
        onRemoveSaved={removeSavedComparison}
      />
    </div>
  );
}
