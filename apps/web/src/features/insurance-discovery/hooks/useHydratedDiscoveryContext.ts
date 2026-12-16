"use client";

import { useEffect, useMemo } from "react";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { hydrateCustomerEngineDraft } from "@/features/financial-intelligence/model/hydrateCustomerEngineDraft";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { getServiceMode } from "@/services/service-provider";
import { evaluatePolicyLensConsentGuards } from "@/features/policylens/services/policyLensAdapter";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";
import {
  evaluateDiscoveryConsentGuards,
  hydrateDiscoveryContext,
} from "../model/evaluateDiscoveryEligibility";
import {
  selectConsentGatedDiscoveryResults,
  useInsuranceDiscoveryStore,
} from "../store/useInsuranceDiscoveryStore";

/**
 * Bridges frozen F4 onboarding, F2-C account & consent settings, and F3 calculations
 * cleanly into INS-F4 screens without mutating any frozen upstream store.
 * Also enforces D1 public-vs-customer separation and D2 consent-revocation purging.
 */
export function useHydratedDiscoveryContext(params?: {
  isAuthenticatedSession?: boolean;
  forceAuthenticatedCustomer?: boolean;
  serviceMode?: "mock" | "live";
}) {
  const effectiveServiceMode = params?.serviceMode ?? getServiceMode();
  const onboardingRecord = useOnboardingStore((s) => s.record);
  const accountProfile = useCustomerWorkspaceStore((s) => s.accountProfile);
  const accountProfileOrigin = useCustomerWorkspaceStore((s) => s.accountProfileOrigin);
  const consents = useCustomerWorkspaceStore((s) => s.consents);

  const supplementalInputs = useFinancialIntelligenceStore((s) => s.supplementalInputs);
  const activeCalculationRun = useFinancialIntelligenceStore((s) => s.activeRun);
  const historyStatus = useFinancialIntelligenceStore(
    (s) => s.capabilityFeedback.history.status,
  );

  const requestedModeRaw = useInsuranceDiscoveryStore((s) => s.requestedMode);
  const activeRecommendationRunRaw = useInsuranceDiscoveryStore(
    (s) => s.activeRecommendationRun,
  );
  const purgeUnconsentedDiscoveryState = useInsuranceDiscoveryStore(
    (s) => s.purgeUnconsentedDiscoveryState,
  );
  const purgeUnconsentedPolicyLensState = usePolicyLensStore(
    (s) => s.purgeUnconsentedPolicyLensState,
  );
  const purgePersonaHistory = useAiAssistantStore((s) => s.purgePersonaHistory);

  const requestedMode = params?.forceAuthenticatedCustomer
    ? "authenticated_customer"
    : requestedModeRaw;
  const isAuthenticatedSession = params?.isAuthenticatedSession ?? true;

  const consentGuards = useMemo(
    () => evaluateDiscoveryConsentGuards(consents),
    [consents],
  );
  const policyConsentGuards = useMemo(
    () => evaluatePolicyLensConsentGuards(consents),
    [consents],
  );

  useEffect(() => {
    const finAllowed = consents.some((c) => c.purpose === "financial_analysis" && c.granted);
    if (
      effectiveServiceMode === "live" &&
      isAuthenticatedSession &&
      finAllowed &&
      activeCalculationRun === null &&
      historyStatus === "idle"
    ) {
      void useFinancialIntelligenceStore.getState().loadCalculationHistory(consents, {
        serviceMode: "live",
        liveApiBaseUrl: getLiveApiBaseUrl(),
      });
    }
  }, [effectiveServiceMode, isAuthenticatedSession, consents, activeCalculationRun, historyStatus]);

  useEffect(() => {
    purgeUnconsentedDiscoveryState(consents);
    purgeUnconsentedPolicyLensState(consents);
    if (!consentGuards.aiExplanationsAndQaAllowed) {
      purgePersonaHistory("navisure_ai");
    }
    if (!policyConsentGuards.aiSummariesAndClaimChecksAllowed) {
      purgePersonaHistory("policylens_ai");
    }
  }, [
    consents,
    purgeUnconsentedDiscoveryState,
    purgeUnconsentedPolicyLensState,
    consentGuards.aiExplanationsAndQaAllowed,
    policyConsentGuards.aiSummariesAndClaimChecksAllowed,
    purgePersonaHistory,
  ]);

  const f3Draft = useMemo(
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

  const context = useMemo(
    () =>
      hydrateDiscoveryContext({
        isAuthenticatedSession,
        requestedMode,
        consents,
        onboardingRecord,
        accountProfile,
        engineDraft: f3Draft,
        activeCalculationRun,
        serviceMode: effectiveServiceMode,
      }),
    [
      isAuthenticatedSession,
      requestedMode,
      consents,
      onboardingRecord,
      accountProfile,
      f3Draft,
      activeCalculationRun,
      effectiveServiceMode,
    ],
  );

  const gatedDiscovery = useMemo(
    () =>
      selectConsentGatedDiscoveryResults({
        context,
        consents,
        activeRun: activeRecommendationRunRaw,
      }),
    [context, consents, activeRecommendationRunRaw],
  );

  return {
    consents,
    consentGuards,
    policyConsentGuards,
    context,
    f3Draft,
    gatedDiscovery,
    onboardingRecord,
    accountProfile,
  };
}
