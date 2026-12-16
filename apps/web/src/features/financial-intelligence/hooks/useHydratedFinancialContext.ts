"use client";

import { useEffect, useMemo } from "react";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { getServiceMode } from "@/services/service-provider";
import {
  evaluateFinancialAnalysisConsent,
  hydrateCustomerEngineDraft,
} from "../model/hydrateCustomerEngineDraft";
import {
  selectConsentGatedFinancialResults,
  useFinancialIntelligenceStore,
} from "../store/useFinancialIntelligenceStore";

/**
 * Shared read-only hydration hook bridging frozen F4 onboarding state and
 * frozen F2-C consent/account preferences into Stage F3 experiences without
 * mutating upstream stores. Automatically purges cached outputs if consent is revoked.
 */
export function useHydratedFinancialContext(serviceMode?: "mock" | "live") {
  const effectiveServiceMode = serviceMode ?? getServiceMode();
  const onboardingRecord = useOnboardingStore((s) => s.record);
  const accountProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const accountProfileOrigin = useCustomerWorkspaceStore(
    (s) => s.accountProfileOrigin,
  );
  const consents = useCustomerWorkspaceStore((s) => s.consents);

  const supplementalInputs = useFinancialIntelligenceStore(
    (s) => s.supplementalInputs,
  );
  const purgeUnconsentedCachedResults = useFinancialIntelligenceStore(
    (s) => s.purgeUnconsentedCachedResults,
  );

  const activeRunRaw = useFinancialIntelligenceStore((s) => s.activeRun);
  const runHistoryRaw = useFinancialIntelligenceStore((s) => s.runHistory);
  const latestComparisonRaw = useFinancialIntelligenceStore(
    (s) => s.latestComparison,
  );
  const savedComparisonsRaw = useFinancialIntelligenceStore(
    (s) => s.savedComparisons,
  );
  const latestSensitivityRunRaw = useFinancialIntelligenceStore(
    (s) => s.latestSensitivityRun,
  );
  const savedSensitivityRunsRaw = useFinancialIntelligenceStore(
    (s) => s.savedSensitivityRuns,
  );

  const consentGuard = useMemo(
    () => evaluateFinancialAnalysisConsent(consents),
    [consents],
  );

  useEffect(() => {
    if (!consentGuard.allowed) {
      purgeUnconsentedCachedResults();
    }
  }, [consentGuard.allowed, purgeUnconsentedCachedResults]);

  const draft = useMemo(
    () =>
      hydrateCustomerEngineDraft({
        onboardingRecord,
        accountProfile,
        accountProfileOrigin,
        consents,
        supplementalInputs,
        serviceMode: effectiveServiceMode,
      }),
    [
      onboardingRecord,
      accountProfile,
      accountProfileOrigin,
      consents,
      supplementalInputs,
      effectiveServiceMode,
    ],
  );

  const gatedResults = useMemo(
    () =>
      selectConsentGatedFinancialResults(
        {
          activeRun: activeRunRaw,
          runHistory: runHistoryRaw,
          latestComparison: latestComparisonRaw,
          savedComparisons: savedComparisonsRaw,
          latestSensitivityRun: latestSensitivityRunRaw,
          savedSensitivityRuns: savedSensitivityRunsRaw,
        },
        consents,
      ),
    [
      activeRunRaw,
      runHistoryRaw,
      latestComparisonRaw,
      savedComparisonsRaw,
      latestSensitivityRunRaw,
      savedSensitivityRunsRaw,
      consents,
    ],
  );

  return {
    draft,
    consents,
    consentGuard,
    gatedResults,
  };
}
