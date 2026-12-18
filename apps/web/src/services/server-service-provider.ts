import type { NaviSureServiceAdapter } from "@navisure/api-client";
import { cache } from "react";
import { getServerSupabaseAccessToken } from "@/lib/supabase/server";
import { createLiveServiceAdapter } from "./live-adapter";
import { mockServiceAdapter } from "./mock-adapter";
import { getServiceMode } from "./service-provider";

const createRequestScopedLiveAdapter = cache(() => {
  const inner = createLiveServiceAdapter({
    getAccessToken: getServerSupabaseAccessToken,
    timeoutMs: 5_500,
  });
  const cachedGetCurrentSession = cache(() => inner.getCurrentSession());
  return {
    ...inner,
    getAuthCapabilities: () => inner.getAuthCapabilities(),
    getCurrentSession: cachedGetCurrentSession,
    listConsents: () => inner.listConsents(),
    getDiscoveryProfile: () => inner.getDiscoveryProfile(),
    listCalculationRuns: () => inner.listCalculationRuns(),
    runFutureShieldScenario: (input) => inner.runFutureShieldScenario(input),
    listSyntheticProducts: () => inner.listSyntheticProducts(),
    getLatestRecommendationRun: () => inner.getLatestRecommendationRun(),
    listPolicyLensAnalyses: () => inner.listPolicyLensAnalyses(),
    getVoiceProviderStatus: () => inner.getVoiceProviderStatus(),
    listSyntheticAdvisors: () => inner.listSyntheticAdvisors(),
    listAdvisorSlots: (advisorId) => inner.listAdvisorSlots(advisorId),
    bookAppointment: (input) => inner.bookAppointment(input),
    getNotificationPreferences: () => inner.getNotificationPreferences(),
    listModelHealth: () => inner.listModelHealth(),
  } satisfies NaviSureServiceAdapter;
});

/**
 * Server-Component / Route-Handler service factory.
 * In `live` mode, injects React per-request `cache()` deduplication over Supabase SSR auth
 * and `/api/v1/auth/me` so layout + page components share a single verified session resolution.
 */
export function getServerNaviSureService(): NaviSureServiceAdapter {
  if (getServiceMode() === "live") {
    return createRequestScopedLiveAdapter();
  }
  return mockServiceAdapter;
}
