"use client";

import { Activity, ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { SettingsHeroSparkleLayer } from "@/features/customer/components/settings/SettingsHeroSparkleLayer";
import { useHydratedFinancialContext } from "../hooks/useHydratedFinancialContext";
import type { SavedSensitivityRun } from "../model/financialIntelligenceTypes";
import { useFinancialIntelligenceStore } from "../store/useFinancialIntelligenceStore";
import { resolveFinancialAdapterOptions } from "../utils/formatFinancialDisplay";
import { BeforeAfterSummaryGrid } from "./futureshield/BeforeAfterSummaryGrid";
import {
  FUTURESHIELD_PRESETS,
  FutureShieldControlsPanel,
} from "./futureshield/FutureShieldControlsPanel";
import { HypotheticalAnalysisDisclaimer } from "./futureshield/HypotheticalAnalysisDisclaimer";
import { SavedStressScenariosList } from "./futureshield/SavedStressScenariosList";
import { ShortfallComparisonChartCard } from "./futureshield/ShortfallComparisonChartCard";

interface FutureShieldExperienceProps {
  serviceMode: "mock" | "live";
}

export function FutureShieldExperience({
  serviceMode,
}: FutureShieldExperienceProps) {
  const { locale, m } = useAppMessages();
  const { consents, consentGuard, gatedResults } = useHydratedFinancialContext();
  const futureShieldFeedback = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.futureShield,
  );
  const runFutureShieldSimulation = useFinancialIntelligenceStore(
    (s) => s.runFutureShieldSimulation,
  );
  const saveCurrentSensitivityRun = useFinancialIntelligenceStore(
    (s) => s.saveCurrentSensitivityRun,
  );
  const removeSavedSensitivityRun = useFinancialIntelligenceStore(
    (s) => s.removeSavedSensitivityRun,
  );

  const initialPreset = FUTURESHIELD_PRESETS[0]!;
  const [params, setParams] = useState<{
    incomeShockPercent: number;
    expenseIncreasePercent: number;
    tenureYears: number;
    proposedCoverInr: number;
    presetId?: string;
    presetLabel?: string;
  }>({
    incomeShockPercent: initialPreset.incomeShockPercent,
    expenseIncreasePercent: initialPreset.expenseIncreasePercent,
    tenureYears: initialPreset.tenureYears,
    proposedCoverInr: initialPreset.proposedCoverInr,
    presetId: initialPreset.id,
    presetLabel: initialPreset.label,
  });

  const adapterOptions = useMemo(
    () => resolveFinancialAdapterOptions(serviceMode),
    [serviceMode],
  );

  useEffect(() => {
    if (!consentGuard.allowed) {
      return;
    }
    if (
      !gatedResults.latestSensitivityRun &&
      futureShieldFeedback.status === "idle"
    ) {
      void runFutureShieldSimulation(params, consents, adapterOptions);
    }
  }, [
    consentGuard.allowed,
    gatedResults.latestSensitivityRun,
    futureShieldFeedback.status,
    params,
    consents,
    runFutureShieldSimulation,
    adapterOptions,
  ]);

  const handleSimulate = async (payload: {
    incomeShockPercent: number;
    expenseIncreasePercent: number;
    tenureYears: number;
    proposedCoverInr: number;
    presetId?: string;
    presetLabel?: string;
  }) => {
    await runFutureShieldSimulation(payload, consents, adapterOptions);
  };

  const handleReloadSaved = (saved: SavedSensitivityRun) => {
    const next = {
      incomeShockPercent: saved.result.input.incomeShockPercent,
      expenseIncreasePercent: saved.result.input.expenseIncreasePercent,
      tenureYears: saved.result.input.tenureYears,
      proposedCoverInr: saved.result.input.proposedCoverInr,
      presetId: saved.result.presetId,
      presetLabel: saved.label,
    };
    setParams(next);
    if (consentGuard.allowed) {
      void runFutureShieldSimulation(next, consents, adapterOptions);
    }
  };

  return (
    <div className="space-y-6" data-testid="futureshield-experience">
      {/* Masthead */}
      <section
        aria-labelledby="futureshield-masthead-title"
        className="relative overflow-hidden rounded-3xl border border-border-interactive/65 bg-card/95 p-5 shadow-sm sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 sm:block"
        >
          <Image
            src="/branding/dashboard/explore-futureshield.jpg"
            alt=""
            fill
            sizes="(min-width: 1024px) 36vw, 45vw"
            className="object-cover object-center opacity-55 dark:opacity-38"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-card via-card/85 to-transparent" />
        </div>

        <SettingsHeroSparkleLayer kind="privacy" />

        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard"
              data-testid="futureshield-back-dashboard-link"
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border-interactive bg-surface/90 px-3 text-[11px] font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>{m.workspace.dashboard}</span>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/45 bg-accent/15 px-3 py-1 text-[11px] font-semibold text-foreground">
              <Activity className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              {m.financial.navFutureShield}
            </span>
          </div>

          <h1
            id="futureshield-masthead-title"
            className="font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            {locale === "en" ? "FutureShield Life-Event Simulator" : m.financial.futureTitle}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            {m.financial.hypotheticalBanner}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/needs-analysis"
              data-testid="futureshield-to-needs-link"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.financial.navNeeds}</span>
            </Link>
            <Link
              href="/needs-analysis/scenarios"
              data-testid="futureshield-to-scenarios-link"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border-interactive bg-surface/90 px-4 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
            >
              <span>{m.financial.navScenarios}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Non-dismissible Hypothetical Analysis Disclaimer */}
      <HypotheticalAnalysisDisclaimer run={gatedResults.latestSensitivityRun} />

      {/* Consent Gate Banner */}
      {!consentGuard.allowed ? (
        <section
          role="alert"
          data-testid="futureshield-consent-paused-banner"
          className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-5 text-xs sm:text-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  FutureShield Sensitivity Paused Without Financial Analysis Consent
                </p>
                <p className="text-muted-foreground">{consentGuard.message}</p>
              </div>
            </div>
            <Link
              href="/settings/privacy"
              data-testid="futureshield-consent-recovery-link"
              className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Manage in Privacy Settings
            </Link>
          </div>
        </section>
      ) : null}

      {/* Controls */}
      <FutureShieldControlsPanel
        incomeShockPercent={params.incomeShockPercent}
        expenseIncreasePercent={params.expenseIncreasePercent}
        tenureYears={params.tenureYears}
        proposedCoverInr={params.proposedCoverInr}
        activePresetId={params.presetId}
        activePresetLabel={params.presetLabel}
        feedback={futureShieldFeedback}
        consentAllowed={consentGuard.allowed}
        canSaveCurrent={Boolean(gatedResults.latestSensitivityRun)}
        onChangeParams={setParams}
        onSimulate={handleSimulate}
        onSaveSnapshot={(label) => saveCurrentSensitivityRun(label)}
      />

      {/* Simulation Charts & Summary (Consent Gated) */}
      {consentGuard.allowed && gatedResults.latestSensitivityRun ? (
        <>
          <BeforeAfterSummaryGrid run={gatedResults.latestSensitivityRun} />
          <ShortfallComparisonChartCard run={gatedResults.latestSensitivityRun} />
        </>
      ) : null}

      {/* Saved Scenarios */}
      <SavedStressScenariosList
        savedRuns={gatedResults.savedSensitivityRuns}
        onLoadSavedParams={handleReloadSaved}
        onRemoveSavedRun={removeSavedSensitivityRun}
      />
    </div>
  );
}
