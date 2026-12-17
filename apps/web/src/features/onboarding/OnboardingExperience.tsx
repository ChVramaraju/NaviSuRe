"use client";

import { useMemo } from "react";
import { AmbientNavigationCanvas } from "@/features/landing/components/AmbientNavigationCanvas";
import { getServiceMode } from "@/services/service-provider";
import { ConversationalOnboardingShell } from "./components/ConversationalOnboardingShell";
import { ManualOnboardingShell } from "./components/ManualOnboardingShell";
import { OnboardingWelcomeBoard } from "./components/OnboardingWelcomeBoard";
import { SharedReviewFoundation } from "./components/SharedReviewFoundation";
import {
  countSharedFieldPopulation,
  getOnboardingBackendReadiness,
} from "./model/onboardingState";
import { useOnboardingStore } from "./store/useOnboardingStore";

export interface OnboardingExperienceProps {
  serviceMode?: "mock" | "live";
}

export function OnboardingExperience({
  serviceMode,
}: OnboardingExperienceProps = {}) {
  const effectiveServiceMode = serviceMode ?? getServiceMode();
  const {
    activeView,
    activeCategory,
    lastCollectionMode,
    record,
    transcript,
    extractions,
    pendingExtractions,
    submissionState,
    submissionMessage,
    submissionReferenceId,
    selectOnboardingMode,
    setActiveView,
    setActiveCategory,
    appendConversationTurn,
    updateSectionFields,
    queuePendingExtractions,
    confirmPendingExtraction,
    dismissPendingExtraction,
    confirmAndSubmitOnboarding,
    resetSubmissionFeedback,
  } = useOnboardingStore();

  const readiness = useMemo(() => getOnboardingBackendReadiness(), []);
  const { addressedCount, totalFields } = useMemo(
    () => countSharedFieldPopulation(record),
    [record],
  );

  return (
    <div className="relative">
      {/* Subtle theme-aware atmospheric wash matching Light Ivory/Dusty Rose & Dark Burgundy/Plum */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-95"
        style={{
          background:
            "radial-gradient(circle at 16% 18%, color-mix(in srgb, var(--nsr-primary) 11%, transparent), transparent 52%), radial-gradient(circle at 84% 24%, color-mix(in srgb, var(--nsr-accent) 16%, transparent), transparent 48%), radial-gradient(circle at 52% 88%, color-mix(in srgb, var(--nsr-secondary) 11%, transparent), transparent 54%)",
        }}
      />

      {/* Shared F1.2.1 / ambientField 2D Ambient Navigation Canvas behind onboarding surfaces */}
      <AmbientNavigationCanvas />

      <div className="relative z-10">
        {activeView === "manual" ? (
          <ManualOnboardingShell
            activeCategory={activeCategory}
            record={record}
            addressedCount={addressedCount}
            totalFields={totalFields}
            onSelectCategory={setActiveCategory}
            onSavePersonal={(updates, advanceNext) => {
              updateSectionFields("personal", updates);
              if (advanceNext) setActiveCategory("family");
            }}
            onSaveFamily={(updates, advanceNext) => {
              updateSectionFields("family", updates);
              if (advanceNext) setActiveCategory("responsibilities");
            }}
            onSaveResponsibilities={(updates, advanceNext) => {
              updateSectionFields("responsibilities", updates);
              if (advanceNext) setActiveCategory("protection");
            }}
            onSaveProtection={(updates, advanceToReview) => {
              updateSectionFields("protection", updates);
              if (advanceToReview) setActiveView("review");
            }}
            onBackToWelcome={() => setActiveView("welcome")}
            onSwitchToConversational={() => selectOnboardingMode("conversational")}
            onOpenSharedReview={() => setActiveView("review")}
          />
        ) : activeView === "conversational" ? (
          <ConversationalOnboardingShell
            serviceMode={effectiveServiceMode}
            activeCategory={activeCategory}
            readiness={readiness}
            record={record}
            transcript={transcript}
            extractions={extractions}
            pendingExtractions={pendingExtractions}
            addressedCount={addressedCount}
            totalFields={totalFields}
            onSelectCategory={setActiveCategory}
            onAppendTurn={appendConversationTurn}
            onQueuePendingExtractions={queuePendingExtractions}
            onConfirmExtraction={confirmPendingExtraction}
            onDismissExtraction={dismissPendingExtraction}
            onBackToWelcome={() => setActiveView("welcome")}
            onSwitchToManual={() => selectOnboardingMode("manual")}
            onOpenSharedReview={() => setActiveView("review")}
          />
        ) : activeView === "review" ? (
          <SharedReviewFoundation
            record={record}
            extractions={extractions}
            pendingExtractions={pendingExtractions}
            submissionState={submissionState}
            submissionMessage={submissionMessage}
            submissionReferenceId={submissionReferenceId}
            lastCollectionMode={lastCollectionMode}
            onEditInManual={(category) => {
              setActiveCategory(category);
              selectOnboardingMode("manual");
            }}
            onEditInConversational={(category) => {
              setActiveCategory(category);
              selectOnboardingMode("conversational");
            }}
            onConfirmSubmit={confirmAndSubmitOnboarding}
            onResetSubmissionFeedback={resetSubmissionFeedback}
            onBackToWelcome={() => setActiveView("welcome")}
          />
        ) : (
          <OnboardingWelcomeBoard
            readiness={readiness}
            lastCollectionMode={lastCollectionMode}
            addressedCount={addressedCount}
            totalFields={totalFields}
            onSelectManual={() => selectOnboardingMode("manual")}
            onSelectConversational={() => selectOnboardingMode("conversational")}
          />
        )}
      </div>
    </div>
  );
}
