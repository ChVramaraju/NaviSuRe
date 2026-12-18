"use client";

import { AlertCircle, ArrowLeft, FileSearch } from "lucide-react";
import Link from "next/link";
import type { SupportedLocale } from "@navisure/shared-config";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConversationalAssistantPanel } from "@/features/ai-assistant/components/ConversationalAssistantPanel";
import { generatePolicyLensAiReply } from "@/features/ai-assistant/services/policyLensAiEngine";
import { submitLiveAdvisorTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import type { PolicyLensTrustLayer } from "../model/policyLensTypes";
import { usePolicyLensStore } from "../store/usePolicyLensStore";

export interface PolicyComparisonExperienceProps {
  serviceMode: "mock" | "live";
}

function getLayerLabel(layer: PolicyLensTrustLayer): string {
  switch (layer) {
    case "verbatim_evidence":
      return "Verbatim";
    case "ai_explanation":
      return "AI Summary";
    case "observation_or_conflict":
      return "Conflict";
    case "missing_or_unsupported":
      return "Missing / Unknown";
  }
}

function getLayerTone(layer: PolicyLensTrustLayer): "success" | "accent" | "warning" | "error" {
  switch (layer) {
    case "verbatim_evidence":
      return "success";
    case "ai_explanation":
      return "accent";
    case "observation_or_conflict":
      return "warning";
    case "missing_or_unsupported":
      return "error";
  }
}

export function PolicyComparisonExperience({
  serviceMode,
}: PolicyComparisonExperienceProps) {
  const { locale, m } = useAppMessages();
  const { policyConsentGuards } = useHydratedDiscoveryContext({
    forceAuthenticatedCustomer: true,
    serviceMode,
  });
  const { analyses, comparisonMatrix, capabilityFeedback, loadAnalyses, comparePolicyPair } =
    usePolicyLensStore();

  const [leftId, setLeftId] = useState<string>(analyses[0]?.analysisId ?? "");
  const [rightId, setRightId] = useState<string>(
    analyses[2]?.analysisId ?? analyses[1]?.analysisId ?? "",
  );

  const adapterOptions = useMemo(
    () => ({
      serviceMode,
      liveApiBaseUrl: getLiveApiBaseUrl(),
    }),
    [serviceMode],
  );

  useEffect(() => {
    if (
      serviceMode === "live" &&
      policyConsentGuards.uploadAndExtractionAllowed &&
      capabilityFeedback.catalog.status === "idle"
    ) {
      void loadAnalyses(adapterOptions);
    }
  }, [
    serviceMode,
    policyConsentGuards.uploadAndExtractionAllowed,
    capabilityFeedback.catalog.status,
    loadAnalyses,
    adapterOptions,
  ]);

  const effectiveLeftId = leftId || analyses[0]?.analysisId || "";
  const effectiveRightId = rightId || analyses[2]?.analysisId || analyses[1]?.analysisId || "";

  useEffect(() => {
    if (effectiveLeftId && effectiveRightId) {
      comparePolicyPair(effectiveLeftId, effectiveRightId);
    }
  }, [effectiveLeftId, effectiveRightId, comparePolicyPair]);

  const leftDoc = analyses.find((a) => a.analysisId === effectiveLeftId) ?? null;
  const rightDoc = analyses.find((a) => a.analysisId === effectiveRightId) ?? null;

  const liveConvIdRef = useRef<string | null>(null);
  const setActivePolicyLensDocId = useAiAssistantStore((s) => s.setActivePolicyLensDocId);
  const compareThreadKey =
    effectiveLeftId && effectiveRightId
      ? `compare:${effectiveLeftId}:${effectiveRightId}`
      : effectiveLeftId
        ? `compare:${effectiveLeftId}`
        : null;

  useEffect(() => {
    liveConvIdRef.current = null;
    setActivePolicyLensDocId(compareThreadKey);
  }, [compareThreadKey, setActivePolicyLensDocId]);

  const handleCompareAiTurn = async (
    question: string,
    inputMode: "text" | "voice",
    spokenLocale?: SupportedLocale,
  ) => {
    if (!leftDoc) {
      return null;
    }

    if (serviceMode !== "mock") {
      try {
        const res = await submitLiveAdvisorTurn({
          message: rightDoc
            ? `Compare policy '${leftDoc.fileName}' against '${rightDoc.fileName}': ${question}`
            : question,
          locale,
          inputMode,
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale,
          scope: "policylens",
          policyDocumentId: leftDoc.analysisId,
          secondaryPolicyDocumentId: rightDoc?.analysisId,
          conversationId: liveConvIdRef.current,
        });
        if (res.conversationId) {
          liveConvIdRef.current = res.conversationId;
        }
        return {
          messageId: res.checkpointId || `live-pl-cmp-${Date.now()}`,
          role: "assistant" as const,
          content: res.assistantReply || "No response returned from PolicyLens comparison AI.",
          inputMode,
          responseLocale: res.responseLocale,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      } catch (err) {
        return {
          messageId: `live-pl-cmp-err-${Date.now()}`,
          role: "assistant" as const,
          content:
            err instanceof Error
              ? err.message
              : "Live PolicyLens comparison AI request failed. Ensure policy_document_intelligence and ai_advisory consents are granted.",
          inputMode,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      }
    }

    return generatePolicyLensAiReply({
      question,
      inputMode,
      activeDocument: leftDoc,
      secondaryDocument: rightDoc,
    });
  };

  return (
    <div className="space-y-6 pb-12" data-testid="policylens-comparison-experience">
      <DiscoveryHeroBanner
        badgeLabel={locale === "en" ? "POL-002 · Compare Policy Documents" : m.discovery.navPolicyCompare}
        title={locale === "en" ? "Compare Policy Wordings & Conflict Flags Side-by-Side" : m.discovery.policyCompareTitle}
        description="Contrast an existing employer group certificate or legacy brochure against another policy across benefits, waiting periods, portability conflicts, and unextracted gaps."
        imageSrc="/branding/discovery/compare-dual-folios.jpg"
        imageAlt="Two linen policy folios balanced side-by-side beneath an antique brass scale"
        asideBadge={
          <StatusBadge tone="neutral">
            {serviceMode === "mock" ? "Synthetic Excerpts · 4-Layer Trust" : "Live Documents"}
          </StatusBadge>
        }
        actions={
          <Link
            href="/policy-lens"
            className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{m.discovery.navPolicyLens}</span>
          </Link>
        }
      />

      {/* Two-Document Selector */}
      <section
        aria-label="Select two policy documents to compare"
        className="grid gap-4 rounded-2xl border border-border bg-card/95 p-5 shadow-xs sm:grid-cols-2"
      >
        <div className="space-y-1.5 text-xs">
          <label htmlFor="policy-compare-left" className="block font-semibold text-foreground">
            First Policy Document
          </label>
          <select
            id="policy-compare-left"
            data-testid="policy-compare-select-left"
            value={effectiveLeftId}
            onChange={(e) => setLeftId(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
          >
            {analyses.map((doc) => (
              <option key={doc.analysisId} value={doc.analysisId}>
                {doc.fileName} ({doc.extractionStatus})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 text-xs">
          <label htmlFor="policy-compare-right" className="block font-semibold text-foreground">
            Second Policy Document
          </label>
          <select
            id="policy-compare-right"
            data-testid="policy-compare-select-right"
            value={effectiveRightId}
            onChange={(e) => setRightId(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-interactive bg-surface px-3 text-foreground"
          >
            {analyses.map((doc) => (
              <option key={doc.analysisId} value={doc.analysisId}>
                {doc.fileName} ({doc.extractionStatus})
              </option>
            ))}
          </select>
        </div>
      </section>

      {serviceMode === "live" && analyses.length < 2 ? (
        <div
          data-testid="policy-compare-live-empty"
          className="rounded-2xl border border-dashed border-border-interactive bg-card/85 p-6 text-center text-xs text-muted-foreground space-y-2"
        >
          <p className="font-semibold text-foreground">
            {capabilityFeedback.catalog.status === "loading"
              ? "Loading your private PolicyLens documents..."
              : "Upload at least two policy documents to compare wordings side-by-side."}
          </p>
          <p>
            Currently available live documents: <strong>{analyses.length}</strong>. Synthetic samples
            remain strictly isolated in Mock / Local Preview mode.
          </p>
          <Link
            href="/policy-lens"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 font-semibold text-primary-foreground"
          >
            <span>Return to PolicyLens Upload</span>
          </Link>
        </div>
      ) : null}

      {capabilityFeedback.compare.status === "error" ? (
        <div
          role="alert"
          data-testid="policy-compare-error"
          className="flex items-center gap-2 rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-4 text-xs text-[var(--nsr-warning-text)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{capabilityFeedback.compare.message}</span>
        </div>
      ) : comparisonMatrix ? (
        <>
          <div
            role="note"
            className="rounded-xl border border-border bg-surface/85 px-4 py-3 text-xs text-muted-foreground"
          >
            {comparisonMatrix.caveatBanner}
          </div>

          <div className="space-y-3" data-testid="policy-compare-rows">
            {comparisonMatrix.rows.map((row) => (
              <article
                key={row.dimension}
                className="rounded-2xl border border-border bg-card/95 p-4 shadow-xs space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-medium text-foreground">{row.label}</h2>
                  {row.hasMaterialDifference ? (
                    <StatusBadge tone="accent">Material Difference</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">Aligned</StatusBadge>
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-border/75 bg-surface/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/policy-lens/${comparisonMatrix.leftAnalysisId}`}
                        className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-2 hover:underline"
                      >
                        <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{comparisonMatrix.leftFileName}</span>
                      </Link>
                      <StatusBadge tone={getLayerTone(row.leftLayer)}>
                        {getLayerLabel(row.leftLayer)}
                      </StatusBadge>
                    </div>
                    <p className="leading-relaxed text-muted-foreground">{row.leftValue}</p>
                  </div>

                  <div className="rounded-xl border border-border/75 bg-surface/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/policy-lens/${comparisonMatrix.rightAnalysisId}`}
                        className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-2 hover:underline"
                      >
                        <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{comparisonMatrix.rightFileName}</span>
                      </Link>
                      <StatusBadge tone={getLayerTone(row.rightLayer)}>
                        {getLayerLabel(row.rightLayer)}
                      </StatusBadge>
                    </div>
                    <p className="leading-relaxed text-muted-foreground">{row.rightValue}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <ConversationalAssistantPanel
            key={compareThreadKey ?? "compare-empty"}
            persona="policylens_ai"
            title="Ask PolicyLens AI About These Document Differences"
            subtitle="Inspect wording differences, portability limitations, cancellation/GST terms, and missing disclosures across these two selected documents."
            welcomeSummary="Comparing the two active PolicyLens documents strictly using extracted verbatim evidence and explicit unknown gaps."
            contextBadgeLabel="2-Document Comparison"
            suggestedQuestions={[
              "What are the biggest differences between these two documents?",
              "Which exclusions or portability gaps differ between them?",
              "Which clauses remain Unknown / Requires Review in these documents?",
            ]}
            sampleVoicePhrase="What are the portability differences between these two documents?"
            consentAllowed={policyConsentGuards.aiSummariesAndClaimChecksAllowed}
            consentBlockedReason={
              policyConsentGuards.blockedReasons[0] ??
              "PolicyLens comparison AI requires both Policy Document Intelligence and AI Advisory consents."
            }
            serviceMode={serviceMode}
            onSubmitTurn={handleCompareAiTurn}
            onExecuteAction={() => undefined}
            testIdPrefix="policylens-compare-ai"
          />
        </>
      ) : null}
    </div>
  );
}
