import type { Metadata } from "next";
import { DashboardSummaryGrid } from "@/features/customer/components/DashboardSummaryGrid";
import { SYNTHETIC_CUSTOMER_ACTIVITY } from "@/services/mock-data";
import { getServiceMode } from "@/services/service-provider";
import { getServerNaviSureService } from "@/services/server-service-provider";

export const metadata: Metadata = {
  title: "Customer Workspace Dashboard · NaviSuRe",
  description:
    "Review your onboarding progress, family-protection journey, protection-gap status, and privacy readiness.",
};

export default async function CustomerDashboardPage() {
  const service = getServerNaviSureService();
  const serviceMode = getServiceMode();

  const session = await service.getCurrentSession().catch(() => null);

  if (serviceMode === "live" && !session) {
    const [voiceStatus, products, advisors] = await Promise.all([
      service.getVoiceProviderStatus().catch(() => ({
        providerConfigured: false,
        inboundSupported: false,
        outboundSupported: false,
        complianceVerified: false,
        statusMessage:
          "Live Indian PSTN Voice AI telephony remains locked until provider & TRAI/DLT verification completes.",
      })),
      service.listSyntheticProducts().catch(() => []),
      service.listSyntheticAdvisors().catch(() => []),
    ]);

    return (
      <DashboardSummaryGrid
        serviceMode={serviceMode}
        session={null}
        profile={null}
        initialConsents={[]}
        latestRun={null}
        products={products}
        recommendationRun={null}
        policyAnalyses={[]}
        advisors={advisors}
        sampleSlots={[]}
        voiceStatus={voiceStatus}
        notificationPrefs={{
          emailEnabled: false,
          inAppEnabled: false,
          smsFallbackEnabled: false,
          whatsappEnabled: false,
          whatsappProviderSupported: false,
          quietHoursStart: "21:00",
          quietHoursEnd: "08:00",
          maxPerWeek: 0,
          optedOutAll: false,
        }}
        syntheticActivity={[]}
      />
    );
  }

  const [
    consents,
    profile,
    runs,
    products,
    recommendationRun,
    policyAnalyses,
    advisors,
    voiceStatus,
    notificationPrefs,
  ] = await Promise.all([
    service.listConsents().catch(() => []),
    service.getDiscoveryProfile().catch(() => null),
    service.listCalculationRuns().catch(() => []),
    service.listSyntheticProducts().catch(() => []),
    service.getLatestRecommendationRun().catch(() => null),
    service.listPolicyLensAnalyses().catch(() => []),
    service.listSyntheticAdvisors().catch(() => []),
    service.getVoiceProviderStatus().catch(() => ({
      providerConfigured: false,
      inboundSupported: false,
      outboundSupported: false,
      complianceVerified: false,
      statusMessage:
        "Voice AI provider is not connected yet. Capability, consent, and applicable Indian requirements must be verified before activation.",
    })),
    service.getNotificationPreferences().catch(() => ({
      emailEnabled: true,
      inAppEnabled: true,
      smsFallbackEnabled: false,
      whatsappEnabled: false,
      whatsappProviderSupported: false,
      quietHoursStart: "21:00",
      quietHoursEnd: "08:00",
      maxPerWeek: 7,
      optedOutAll: false,
    })),
  ]);

  const hasFinancialConsent =
    serviceMode === "mock" ||
    consents.some((c) => c.purpose === "financial_analysis" && c.granted);
  const firstAdvisorId = advisors[0]?.advisorId;
  const sampleSlots = firstAdvisorId
    ? await service.listAdvisorSlots(firstAdvisorId).catch(() => [])
    : [];

  return (
    <DashboardSummaryGrid
      serviceMode={serviceMode}
      session={session}
      profile={profile}
      initialConsents={consents}
      latestRun={hasFinancialConsent ? (runs[0] ?? null) : null}
      products={products}
      recommendationRun={recommendationRun}
      policyAnalyses={policyAnalyses}
      advisors={advisors}
      sampleSlots={sampleSlots}
      voiceStatus={voiceStatus}
      notificationPrefs={notificationPrefs}
      syntheticActivity={serviceMode === "mock" ? SYNTHETIC_CUSTOMER_ACTIVITY : []}
    />
  );
}
