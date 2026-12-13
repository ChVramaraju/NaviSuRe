"use client";

import { useState } from "react";
import type {
  AdvisorDirectoryEntry,
  AuthSession,
  AvailabilitySlot,
  CustomerDiscoveryProfile,
  FinancialCalculationRun,
  InsuranceProduct,
  NotificationPreferences,
  PolicyLensDocumentAnalysis,
  RecommendationRun,
  VoiceProviderStatus,
} from "@navisure/shared-types";
import type { SyntheticCustomerActivityItem } from "@/services/mock-data";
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
  profile: CustomerDiscoveryProfile;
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

  return (
    <CustomerWorkspaceShell
      serviceMode={serviceMode}
      session={session}
      syntheticProfile={profile}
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
            session={session}
            syntheticProfile={profile}
            serviceMode={serviceMode}
            onOpenPreviewModal={() => setModalTopic("financial-health")}
          />
        </DashboardWidgetBoundary>

        <DashboardWidgetBoundary widgetTitle="Protection Snapshot">
          <ProtectionSnapshotBar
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
        syntheticProfile={profile}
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
