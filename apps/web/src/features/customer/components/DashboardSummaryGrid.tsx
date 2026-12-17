"use client";

import { useState } from "react";
import type {
  AdvisorDirectoryEntry,
  AuthSession,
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
import type { SyntheticCustomerActivityItem } from "@/services/mock-data";
import { useLiveCustomerSessionSync } from "../hooks/useLiveCustomerSessionSync";
import { useCustomerWorkspaceStore } from "../store/useCustomerWorkspaceStore";
import { CustomerWorkspaceShell } from "./CustomerWorkspaceShell";
import { FeaturePreviewModal, type FeaturePreviewTopic } from "./FeaturePreviewModal";
import { CustomerHeroBanner } from "./hero/CustomerHeroBanner";
import { DashboardWidgetBoundary } from "./widgets/DashboardWidgetBoundary";
import { ExploreNaviSuReGrid } from "./widgets/ExploreNaviSuReGrid";
import { ProtectionSnapshotBar } from "./widgets/ProtectionSnapshotBar";
import { SecondaryWorkspaceRow } from "./widgets/SecondaryWorkspaceRow";

export interface DashboardSummaryGridProps {
  serviceMode: "mock" | "live";
  session: AuthSession | null;
  profile: CustomerDiscoveryProfile | null;
  initialConsents?: ConsentRecord[];
  latestRun: FinancialCalculationRun | null;
  products: InsuranceProduct[];
  recommendationRun: RecommendationRun | null;
  policyAnalyses: PolicyLensDocumentAnalysis[];
  advisors: AdvisorDirectoryEntry[];
  sampleSlots: AvailabilitySlot[];
  voiceStatus: VoiceProviderStatus;
  notificationPrefs: NotificationPreferences;
  syntheticActivity: SyntheticCustomerActivityItem[];
  implementedRoutes?: ReadonlySet<string>;
}

export function DashboardSummaryGrid({
  serviceMode,
  session,
  profile,
  initialConsents,
  latestRun,
  products,
  recommendationRun,
  policyAnalyses,
  advisors,
  sampleSlots,
  voiceStatus,
  notificationPrefs,
  syntheticActivity,
}: DashboardSummaryGridProps) {
  const [modalTopic, setModalTopic] = useState<FeaturePreviewTopic>(null);
  const consents = useCustomerWorkspaceStore((s) => s.consents);
  const platformAcknowledged = useCustomerWorkspaceStore((s) => s.platformAcknowledged);
  const { activeSession, sessionStatus, hydratedProfile } = useLiveCustomerSessionSync({
    serviceMode,
    ssrSession: session,
    initialConsents,
    initialProfile: profile,
    initialCapabilities: { voiceStatus, notificationPreferences: notificationPrefs },
  });
  const effectiveProfile = hydratedProfile !== undefined ? hydratedProfile : profile;

  return (
    <CustomerWorkspaceShell
      serviceMode={serviceMode}
      session={activeSession}
      syntheticProfile={effectiveProfile}
      initialConsents={initialConsents}
      notificationPrefs={notificationPrefs}
      voiceStatus={voiceStatus}
      syntheticActivity={syntheticActivity}
      onOpenFeatureModal={(topic) => setModalTopic(topic)}
    >
      <div
        data-testid="customer-dashboard-grid"
        className="mx-auto max-w-6xl space-y-5"
      >
        <DashboardWidgetBoundary widgetTitle="Family Protection Hero">
          <CustomerHeroBanner
            session={activeSession}
            sessionStatus={sessionStatus}
            syntheticProfile={effectiveProfile}
            serviceMode={serviceMode}
            onOpenPreviewModal={() => setModalTopic("financial-health")}
          />
        </DashboardWidgetBoundary>

        <DashboardWidgetBoundary widgetTitle="Protection Snapshot">
          <ProtectionSnapshotBar
            serviceMode={serviceMode}
            latestRun={latestRun}
            onViewFullAnalysis={() => setModalTopic("financial-health")}
          />
        </DashboardWidgetBoundary>

        <DashboardWidgetBoundary widgetTitle="Explore NaviSuRe">
          <ExploreNaviSuReGrid
            products={products}
            recommendationRun={recommendationRun}
            policyAnalyses={policyAnalyses}
            onSelectFeature={(topic) => setModalTopic(topic)}
          />
        </DashboardWidgetBoundary>

        <DashboardWidgetBoundary widgetTitle="Workspace Operations">
          <SecondaryWorkspaceRow
            serviceMode={serviceMode}
            advisors={advisors}
            notificationPrefs={notificationPrefs}
            voiceStatus={voiceStatus}
            onSelectFeature={(topic) => setModalTopic(topic)}
          />
        </DashboardWidgetBoundary>
      </div>

      <FeaturePreviewModal
        topic={modalTopic}
        onClose={() => setModalTopic(null)}
        latestRun={latestRun}
        syntheticProfile={effectiveProfile}
        products={products}
        recommendationRun={recommendationRun}
        policyAnalyses={policyAnalyses}
        advisors={advisors}
        sampleSlots={sampleSlots}
        notificationPrefs={notificationPrefs}
        voiceStatus={voiceStatus}
        consents={consents}
        platformAcknowledged={platformAcknowledged}
        syntheticActivity={syntheticActivity}
      />
    </CustomerWorkspaceShell>
  );
}
