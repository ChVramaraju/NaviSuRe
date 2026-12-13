import type { Metadata } from "next";
import { DashboardSummaryGrid } from "@/features/customer/components/DashboardSummaryGrid";
import { SYNTHETIC_CUSTOMER_ACTIVITY } from "@/services/mock-data";
import { getNaviSureService, getServiceMode } from "@/services/service-provider";

export const metadata: Metadata = {
  title: "Customer Workspace Dashboard · NaviSuRe",
  description:
    "Review your onboarding progress, family-protection journey, synthetic protection-gap preview, and privacy readiness.",
};

export default async function CustomerDashboardPage() {
  const service = getNaviSureService();
  const serviceMode = getServiceMode();

  const [
    session,
    profile,
    runs,
    products,
    recommendationRun,
    policyAnalyses,
    advisors,
    sampleSlots,
    voiceStatus,
    notificationPrefs,
  ] = await Promise.all([
    service.getCurrentSession(),
    service.getDiscoveryProfile(),
    service.listCalculationRuns(),
    service.listSyntheticProducts(),
    service.getLatestRecommendationRun(),
    service.listPolicyLensAnalyses(),
    service.listSyntheticAdvisors(),
    service.listAdvisorSlots("syn-adv-01"),
    service.getVoiceProviderStatus(),
    service.getNotificationPreferences(),
  ]);

  return (
    <DashboardSummaryGrid
      serviceMode={serviceMode}
      session={session}
      profile={profile}
      latestRun={runs[0] ?? null}
      products={products}
      recommendationRun={recommendationRun}
      policyAnalyses={policyAnalyses}
      advisors={advisors}
      sampleSlots={sampleSlots}
      voiceStatus={voiceStatus}
      notificationPrefs={notificationPrefs}
      syntheticActivity={SYNTHETIC_CUSTOMER_ACTIVITY}
    />
  );
}
