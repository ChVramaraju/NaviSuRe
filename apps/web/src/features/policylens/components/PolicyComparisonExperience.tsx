"use client";

import { AlertCircle, ArrowLeft, FileSearch } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConversationalAssistantPanel } from "@/features/ai-assistant/components/ConversationalAssistantPanel";
import { generatePolicyLensAiReply } from "@/features/ai-assistant/services/policyLensAiEngine";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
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
  });
  const { analyses, comparisonMatrix, capabilityFeedback, comparePolicyPair } =
    usePolicyLensStore();

  const [leftId, setLeftId] = useState<string>(analyses[0]?.analysisId ?? "");
  const [rightId, setRightId] = useState<string>(
    analyses[2]?.analysisId ?? analyses[1]?.analysisId ?? "",
  );

  useEffect(() => {
    if (leftId && rightId) {
      comparePolicyPair(leftId, rightId);
    }
  }, [leftId, rightId, comparePolicyPair]);

  const leftDoc = analyses.find((a) => a.analysisId === leftId) ?? null;
  const rightDoc = analyses.find((a) => a.analysisId === rightId) ?? null;

  const handleCompareAiTurn = async (question: string, inputMode: "text" | "voice") => {
    if (serviceMode !== "mock") {
      return {
        messageId: `live-pl-cmp-${Date.now()}`,
        role: "assistant" as const,
        content:
          "Live PolicyLens document comparison AI is unavailable until the Stage 4 backend connects.",
        inputMode,
        createdAt: new Date().toISOString(),
        dataOrigin: "live_verified_llm" as const,
      };
    }

    if (!leftDoc) {
      return null;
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
            value={leftId}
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
            value={rightId}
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
