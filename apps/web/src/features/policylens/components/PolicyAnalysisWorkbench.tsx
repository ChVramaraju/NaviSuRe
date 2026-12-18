"use client";

import {
  AlertTriangle,
  ArrowLeft,
  BookOpenText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSearch,
  FileText,
  Flag,
  HelpCircle,
  Quote,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import type { SupportedLocale } from "@navisure/shared-config";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppMessages } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConversationalAssistantPanel } from "@/features/ai-assistant/components/ConversationalAssistantPanel";
import type { AssistantActionChip } from "@/features/ai-assistant/model/aiAssistantTypes";
import { generatePolicyLensAiReply } from "@/features/ai-assistant/services/policyLensAiEngine";
import { submitLiveAdvisorTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { D2ConsentGateCard } from "@/features/insurance-discovery/components/D2ConsentGateCard";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import { policyLensService } from "../services/policyLensAdapter";
import { selectConsentGatedPolicyLensResults, usePolicyLensStore } from "../store/usePolicyLensStore";

export interface PolicyAnalysisWorkbenchProps {
  analysisId: string;
  serviceMode: "mock" | "live";
}

const SAMPLE_CLAIMS_BY_ID: Record<string, string[]> = {
  "syn-policylens-001": [
    "Does this pay Sum Assured on Death while the policy is in force?",
    "Does this cover involuntary job loss or hospital bills?",
  ],
  "syn-policylens-002": [
    "This employer group cover remains active for 25 years even if I resign.",
    "What is the exact post-resignation individual conversion price?",
  ],
  "syn-policylens-003": [
    "If I cancel after 18 months, I receive 100% including GST.",
    "How does the 12-month suicide waiting clause apply on revival?",
  ],
};

export function PolicyAnalysisWorkbench({
  analysisId,
  serviceMode,
}: PolicyAnalysisWorkbenchProps) {
  const { locale, m } = useAppMessages();
  const { consents, policyConsentGuards } = useHydratedDiscoveryContext({
    isAuthenticatedSession: serviceMode === "mock" ? true : true,
    forceAuthenticatedCustomer: true,
    serviceMode,
  });

  const {
    analyses,
    humanReviewReceipts,
    capabilityFeedback,
    loadAnalyses,
    verifyPolicyClaim,
    flagDocumentForHumanReview,
  } = usePolicyLensStore();

  const rawDoc = useMemo(
    () => analyses.find((a) => a.analysisId === analysisId) ?? null,
    [analyses, analysisId],
  );

  const gated = useMemo(
    () =>
      selectConsentGatedPolicyLensResults({
        consents,
        activeAnalysis: rawDoc,
      }),
    [consents, rawDoc],
  );

  const doc = gated.analysis;

  const [verbatimOnly, setVerbatimOnly] = useState(false);
  const [sectionSelection, setSectionSelection] = useState({ analysisId, idx: 0 });
  const selectedSectionIdx = sectionSelection.analysisId === analysisId ? sectionSelection.idx : 0;
  const setSelectedSectionIdx = (idx: number) => setSectionSelection({ analysisId, idx });
  const [claimInput, setClaimInput] = useState("");
  const [claimBusy, setClaimBusy] = useState(false);
  const [reviewReason, setReviewReason] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [docDownloadBusy, setDocDownloadBusy] = useState(false);
  const [docDownloadError, setDocDownloadError] = useState<string | null>(null);
  const liveConvIdRef = useRef<string | null>(null);
  const setActivePolicyLensDocId = useAiAssistantStore((s) => s.setActivePolicyLensDocId);

  useEffect(() => {
    liveConvIdRef.current = null;
    setActivePolicyLensDocId(analysisId);
  }, [analysisId, setActivePolicyLensDocId]);

  const adapterOptions = useMemo(
    () => ({
      serviceMode,
      liveApiBaseUrl: getLiveApiBaseUrl(),
    }),
    [serviceMode],
  );

  useEffect(() => {
    if (serviceMode === "live" && !rawDoc && policyConsentGuards.uploadAndExtractionAllowed) {
      void loadAnalyses(adapterOptions);
    }
  }, [
    serviceMode,
    rawDoc,
    policyConsentGuards.uploadAndExtractionAllowed,
    loadAnalyses,
    adapterOptions,
  ]);

  const documentPages = useMemo(() => {
    if (!doc) return [1];
    const pages = Array.from(
      new Set(
        doc.sections
          .map((section) => section.citation.pageNumber ?? 1)
          .filter((page) => Number.isFinite(page)),
      ),
    ).sort((a, b) => a - b);
    return pages.length > 0 ? pages : [1];
  }, [doc]);

  if (!doc) {
    return (
      <div
        data-testid="policylens-doc-not-found"
        className="rounded-3xl border border-border bg-card p-8 text-center space-y-3"
      >
        <h1 className="font-display text-2xl font-medium text-foreground">
          Policy Document Not Found or Access Paused
        </h1>
        <p className="mx-auto max-w-lg text-xs text-muted-foreground">
          Session-uploaded documents require active PolicyLens ingestion consent, or the requested
          analysis ID does not exist in this session.
        </p>
        <Link
          href="/policy-lens"
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Return to PolicyLens Library</span>
        </Link>
      </div>
    );
  }

  const handleOpenSignedDocument = async () => {
    setDocDownloadBusy(true);
    setDocDownloadError(null);
    const res = await policyLensService.getSignedDocumentUrl(doc.analysisId, adapterOptions);
    setDocDownloadBusy(false);
    if (!res.ok) {
      setDocDownloadError(res.message);
      return;
    }
    const targetUrl =
      res.data.signedUrl.startsWith("http")
        ? res.data.signedUrl
        : `${getLiveApiBaseUrl().replace(/\/api\/v1$/, "")}${res.data.signedUrl}`;
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  };

  const activeSection = doc.sections[selectedSectionIdx] ?? doc.sections[0];
  const sampleClaims =
    SAMPLE_CLAIMS_BY_ID[doc.analysisId] ?? SAMPLE_CLAIMS_BY_ID["syn-policylens-001"]!;

  const activePageNumber = activeSection?.citation.pageNumber ?? documentPages[0] ?? 1;
  const activePageIndex = Math.max(0, documentPages.indexOf(activePageNumber));

  const jumpToPage = (pageNum: number) => {
    const firstMatchIdx = doc.sections.findIndex(
      (section) => (section.citation.pageNumber ?? 1) === pageNum,
    );
    if (firstMatchIdx >= 0) {
      setSelectedSectionIdx(firstMatchIdx);
    }
  };

  const handlePolicyLensAssistantAction = (action: AssistantActionChip) => {
    if (action.type === "jump_to_clause") {
      if (
        typeof action.sectionIndex === "number" &&
        action.sectionIndex >= 0 &&
        action.sectionIndex < doc.sections.length
      ) {
        setSelectedSectionIdx(action.sectionIndex);
      } else if (typeof action.pageNumber === "number") {
        jumpToPage(action.pageNumber);
      }
      if (typeof document !== "undefined") {
        document
          .querySelector('[data-testid="policylens-document-preview"]')
          ?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      }
    }
  };

  const handlePolicyLensAiTurn = async (
    question: string,
    inputMode: "text" | "voice",
    spokenLocale?: SupportedLocale,
  ) => {
    if (serviceMode !== "mock") {
      try {
        const res = await submitLiveAdvisorTurn({
          message: question,
          locale,
          inputMode,
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale,
          scope: "policylens",
          policyDocumentId: doc.analysisId,
          conversationId: liveConvIdRef.current,
        });
        if (res.conversationId) {
          liveConvIdRef.current = res.conversationId;
        }
        return {
          messageId: res.checkpointId || `live-pl-ai-${Date.now()}`,
          role: "assistant" as const,
          content: res.assistantReply || "No response received from PolicyLens AI.",
          inputMode,
          responseLocale: res.responseLocale,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      } catch (err) {
        return {
          messageId: `live-pl-err-${Date.now()}`,
          role: "assistant" as const,
          content:
            err instanceof Error
              ? err.message
              : "Live PolicyLens AI request failed. Ensure `policy_document_intelligence` and `ai_advisory` consents are granted.",
          inputMode,
          createdAt: new Date().toISOString(),
          dataOrigin: "live_verified_llm" as const,
        };
      }
    }

    return generatePolicyLensAiReply({
      question,
      inputMode,
      activeDocument: rawDoc ?? doc,
    });
  };

  const handleVerifyClaim = async (claimText: string) => {
    const trimmed = claimText.trim();
    if (!trimmed) return;
    setClaimBusy(true);
    await verifyPolicyClaim({
      analysisId: doc.analysisId,
      claimText: trimmed,
      consents,
      options: adapterOptions,
    });
    setClaimInput("");
    setClaimBusy(false);
  };

  const handleFlagReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewBusy(true);
    const receipt = await flagDocumentForHumanReview({
      analysisId: doc.analysisId,
      reason: reviewReason,
      options: adapterOptions,
    });
    setReviewBusy(false);
    if (receipt) setReviewReason("");
  };

  return (
    <div className="space-y-6 pb-12" data-testid="policylens-analysis-workbench">
      {/* Top Breadcrumb + Trust Mode Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-5 shadow-xs">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/policy-lens"
              data-testid="workbench-back-to-policylens"
              className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2 dark:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.discovery.navPolicyLens}</span>
            </Link>
            <span aria-hidden="true" className="text-muted-foreground">
              /
            </span>
            <StatusBadge
              tone={doc.extractionStatus === "requires_review" ? "warning" : "success"}
            >
              {doc.extractionStatus === "requires_review"
                ? m.discovery.humanReview
                : doc.extractionStatus}
            </StatusBadge>
            <StatusBadge tone="neutral">
              {doc.dataOrigin === "live_verified" ? "Live OCR" : "Synthetic Demo Excerpt"}
            </StatusBadge>
          </div>
          <h1 className="font-display text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            {doc.fileName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {serviceMode === "live" && doc.dataOrigin === "live_verified" ? (
            <button
              type="button"
              disabled={docDownloadBusy}
              data-testid="policylens-open-signed-doc"
              onClick={() => void handleOpenSignedDocument()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:bg-elevated disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{docDownloadBusy ? "Generating Signed URL..." : "View Original Document"}</span>
            </button>
          ) : null}

          <button
            type="button"
            role="switch"
            aria-checked={verbatimOnly}
            data-testid="toggle-verbatim-only"
            onClick={() => setVerbatimOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              verbatimOnly
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{m.discovery.verbatimOnly}</span>
          </button>

          <Link
            href="/policy-lens/compare"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-2 text-xs font-semibold text-foreground hover:bg-elevated"
          >
            <Scale className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
            <span>{m.discovery.navPolicyCompare}</span>
          </Link>
        </div>
      </div>

      {/* Mandatory 4-Layer Evidence & Trust Legend */}
      {docDownloadError ? (
        <div
          role="alert"
          data-testid="policylens-signed-url-error"
          className="rounded-xl border border-border-interactive bg-[var(--nsr-error-bg)] px-4 py-2.5 text-xs text-[var(--nsr-error-text)]"
        >
          {docDownloadError}
        </div>
      ) : null}

      <section
        aria-label="Four-layer policy trust legend"
        data-testid="four-layer-trust-legend"
        className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs"
      >
        <div className="rounded-xl border border-emerald-700/30 bg-[var(--nsr-success-bg)]/40 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-success-text)]">
            <Quote className="h-3.5 w-3.5" aria-hidden="true" />
            <span>1. Verbatim Evidence</span>
          </p>
          <p className="mt-1 text-[11px] text-foreground/85">
            Exact quoted wording tied to page &amp; clause reference.
          </p>
        </div>

        <div className="rounded-xl border border-[#80617C]/35 bg-[#80617C]/10 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-primary dark:text-accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>2. AI Explanation</span>
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Non-binding plain-language interpretation (consent-gated).
          </p>
        </div>

        <div className="rounded-xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-warning-text)]">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>3. Observation / Conflict</span>
          </p>
          <p className="mt-1 text-[11px] text-foreground/90">
            Marketing vs. wording tension or portability limitation.
          </p>
        </div>

        <div className="rounded-xl border border-border-interactive/60 bg-[var(--nsr-error-bg)]/70 p-3">
          <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-error-text)]">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>4. Missing / Unsupported</span>
          </p>
          <p className="mt-1 text-[11px] text-foreground/90">
            Insufficient evidence — requires human review, never guessed.
          </p>
        </div>
      </section>

      {!policyConsentGuards.aiSummariesAndClaimChecksAllowed ? (
        <D2ConsentGateCard
          title="Enable Full PolicyLens AI Summaries & Claim Verifier"
          description="Verbatim wording quotes remain readable below, while plain-language AI interpretations and claim verification require both PolicyLens Document Intelligence and ai_advisory consents."
          requiredPurposes={["policy_document_intelligence", "ai_advisory"]}
          serviceMode={serviceMode}
          testId="workbench-consent-gate"
        />
      ) : null}

      {/* Main Split-Pane Document Preview + Evidence Workbench */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Pane: Original Document Preview & Page Navigation + Extracted Clauses */}
        <div className="space-y-4 lg:col-span-6">
          {/* Interactive Document Preview & Page Navigator */}
          <section
            aria-label="Original document preview and page navigation"
            data-testid="policylens-document-preview"
            className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <h2 className="font-display text-xl font-medium text-foreground">
                  Document Preview · Page {activePageNumber}
                </h2>
              </div>

              <div className="flex items-center gap-1.5" role="group" aria-label="Document page navigation">
                <button
                  type="button"
                  data-testid="preview-prev-page"
                  disabled={activePageIndex <= 0}
                  onClick={() => {
                    const prevPage = documentPages[activePageIndex - 1];
                    if (typeof prevPage === "number") jumpToPage(prevPage);
                  }}
                  aria-label="Previous extracted page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-surface text-foreground hover:bg-elevated disabled:opacity-45"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                {documentPages.map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    data-testid={`preview-page-btn-${pageNum}`}
                    onClick={() => jumpToPage(pageNum)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      pageNum === activePageNumber
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                    }`}
                  >
                    Pg {pageNum}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="preview-next-page"
                  disabled={activePageIndex >= documentPages.length - 1}
                  onClick={() => {
                    const nextPage = documentPages[activePageIndex + 1];
                    if (typeof nextPage === "number") jumpToPage(nextPage);
                  }}
                  aria-label="Next extracted page"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-surface text-foreground hover:bg-elevated disabled:opacity-45"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Simulated Folio Sheet showing extracted clauses on active page without fabricated OCR bounding boxes */}
            <div className="rounded-2xl border border-border-interactive/60 bg-surface/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2 text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">{doc.fileName}</span>
                <span className="font-mono">
                  {doc.dataOrigin === "live_verified"
                    ? "Verified Document Stream"
                    : "Synthetic Policy Excerpt Folio (No Raw PDF Coordinates)"}
                </span>
              </div>

              <div className="space-y-2.5">
                {doc.sections.map((section, idx) => {
                  const sectionPage = section.citation.pageNumber ?? 1;
                  if (sectionPage !== activePageNumber) return null;
                  const isSelected = idx === selectedSectionIdx;

                  return (
                    <button
                      key={`${section.sectionName}-${idx}`}
                      type="button"
                      data-testid={`preview-clause-highlight-${idx}`}
                      onClick={() => setSelectedSectionIdx(idx)}
                      className={`w-full rounded-xl border p-3 text-left text-xs transition-all ${
                        isSelected
                          ? "border-primary bg-primary/8 ring-2 ring-primary/25 dark:border-accent dark:ring-accent/25"
                          : "border-border bg-card/80 hover:border-border-interactive"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {section.sectionName}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {section.citation.sectionRef ?? "Clause"} · Page {sectionPage}
                        </span>
                      </div>
                      <p className="mt-1.5 font-serif text-xs leading-relaxed text-foreground/90">
                        “{section.verbatimWording}”
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section
            aria-label="Extracted policy clauses"
            data-testid="policylens-clause-explorer"
            className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-medium text-foreground">
                Extracted Clauses ({doc.sections.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {doc.sections.map((section, idx) => (
                  <button
                    key={section.sectionName}
                    type="button"
                    data-testid={`clause-tab-${idx}`}
                    onClick={() => setSelectedSectionIdx(idx)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      idx === selectedSectionIdx
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border-interactive bg-surface text-foreground hover:bg-elevated"
                    }`}
                  >
                    {section.sectionName}
                  </button>
                ))}
              </div>
            </div>

            {activeSection ? (
              <div className="space-y-3" data-testid="active-clause-detail">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <StatusBadge tone="accent">
                    Category: {activeSection.category.replaceAll("_", " ")}
                  </StatusBadge>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Page {activeSection.citation.pageNumber ?? "?"} ·{" "}
                    {activeSection.citation.sectionRef ?? "Clause Ref"} · Confidence{" "}
                    {typeof activeSection.citation.extractionConfidence === "number"
                      ? `${Math.round(activeSection.citation.extractionConfidence * 100)}%`
                      : "Unknown"}
                  </span>
                </div>

                {/* LAYER 1: VERBATIM EVIDENCE */}
                <div
                  data-testid="layer-verbatim-evidence"
                  className="rounded-2xl border-l-4 border-emerald-700 bg-[var(--nsr-success-bg)]/35 p-4 text-xs space-y-1.5 dark:border-emerald-400"
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[var(--nsr-success-text)] uppercase">
                    <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Layer 1 · Verbatim Evidence Quote</span>
                  </p>
                  <blockquote className="font-serif text-sm leading-relaxed text-foreground">
                    “{activeSection.verbatimWording}”
                  </blockquote>
                </div>

                {/* LAYER 2: AI EXPLANATION (Hidden when Verbatim-Only is active) */}
                {!verbatimOnly ? (
                  <div
                    data-testid="layer-ai-explanation"
                    className="rounded-2xl border border-[#80617C]/35 bg-surface/90 p-4 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-primary uppercase dark:text-accent">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Layer 2 · AI Plain-Language Explanation</span>
                      </span>
                      <StatusBadge tone={gated.aiSummariesVisible ? "neutral" : "warning"}>
                        {gated.aiSummariesVisible ? "Non-Binding Summary" : "Paused"}
                      </StatusBadge>
                    </div>
                    <p className="leading-relaxed text-muted-foreground">
                      {activeSection.plainLanguageSummary}
                    </p>
                  </div>
                ) : null}

                {/* Provenance Drawer Metadata */}
                <div className="rounded-xl border border-border bg-surface/75 p-3 text-[11px] text-muted-foreground space-y-1">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <BookOpenText className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                    <span>Citation &amp; Parser Provenance</span>
                  </p>
                  <p>
                    {activeSection.citation.publisher} · {activeSection.citation.documentTitle} ·
                    Parser <code>{activeSection.citation.parserOrOcrVersion ?? "unknown"}</code> ·
                    Checksum <code>{activeSection.citation.checksum}</code> · Review:{" "}
                    <strong>{activeSection.citation.reviewStatus}</strong>
                  </p>
                </div>
              </div>
            ) : null}
          </section>

          {/* LAYER 3 & 4: Conflicts & Missing Disclosures */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section
              data-testid="layer-conflicts-panel"
              className="rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/35 p-4 text-xs space-y-2"
            >
              <h3 className="flex items-center gap-1.5 font-semibold text-[var(--nsr-warning-text)]">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Layer 3 · Observations &amp; Conflicts ({doc.conflictsDetected.length})</span>
              </h3>
              {doc.conflictsDetected.length === 0 ? (
                <p className="text-muted-foreground">No conflicts recorded in active excerpt.</p>
              ) : (
                <ul className="space-y-1.5 text-foreground/90">
                  {doc.conflictsDetected.map((conflict, idx) => (
                    <li key={idx}>• {conflict}</li>
                  ))}
                </ul>
              )}
            </section>

            <section
              data-testid="layer-missing-panel"
              className="rounded-2xl border border-border-interactive/60 bg-[var(--nsr-error-bg)]/60 p-4 text-xs space-y-2"
            >
              <h3 className="flex items-center gap-1.5 font-semibold text-[var(--nsr-error-text)]">
                <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Layer 4 · Missing / Unsupported ({doc.missingInformation.length})</span>
              </h3>
              {doc.missingInformation.length === 0 ? (
                <p className="text-muted-foreground">No missing fields flagged in sample.</p>
              ) : (
                <ul className="space-y-1.5 text-foreground/90">
                  {doc.missingInformation.map((missing, idx) => (
                    <li key={idx}>• {missing}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* Right Pane: Policy Insights Digest, PolicyLens AI Assistant, Claim Verifier & Human Review */}
        <div className="space-y-4 lg:col-span-6">
          {/* Policy Insights Summary Digest */}
          <section
            aria-label="Policy insights digest"
            data-testid="policy-insights-digest"
            className="rounded-2xl border border-border bg-card/95 p-4 shadow-xs space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-foreground">
                Policy Insights Summary
              </h2>
              <StatusBadge tone={doc.conflictsDetected.length > 0 ? "warning" : "success"}>
                {doc.sections.length} Clauses · {doc.conflictsDetected.length} Conflicts
              </StatusBadge>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-border/75 bg-surface/80 p-2.5">
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Extracted Sections
                </p>
                <p className="mt-0.5 text-sm font-bold text-foreground">{doc.sections.length}</p>
              </div>
              <div className="rounded-xl border border-border/75 bg-surface/80 p-2.5">
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Portability / Conflicts
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--nsr-warning-text)]">
                  {doc.conflictsDetected.length} Flagged
                </p>
              </div>
              <div className="rounded-xl border border-border/75 bg-surface/80 p-2.5">
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Unknown / Unverified
                </p>
                <p className="mt-0.5 text-sm font-bold text-[var(--nsr-error-text)]">
                  {doc.missingInformation.length} Items
                </p>
              </div>
            </div>
          </section>

          {/* Dedicated PolicyLens AI — Document-Scoped Assistant with Voice */}
          <ConversationalAssistantPanel
            key={doc.analysisId}
            persona="policylens_ai"
            title="NaviSuRe PolicyLens AI — Your Policy Understanding Assistant"
            subtitle="Ask questions scoped strictly to the currently open document's extracted clauses, exclusions, claim verifier evidence, and missing schedules."
            welcomeSummary={`Grounded strictly in ${doc.fileName}. Every reply separates Verbatim Wording, Plain-Language Meaning, Conflicts, and Missing / Requires Human Review without inventing coverage.`}
            contextBadgeLabel={`Doc: ${doc.fileName}`}
            suggestedQuestions={[
              "What is covered under this policy excerpt?",
              "Is job loss, redundancy, or hospitalization covered here?",
              "Does my employer group cover stay valid if I leave my company?",
              "What happens on lapse, cancellation, or GST refund after 18 months?",
              "Which schedules or facts are missing or require human review?",
            ]}
            sampleVoicePhrase="Does this policy stay active if I leave my employer?"
            consentAllowed={policyConsentGuards.aiSummariesAndClaimChecksAllowed}
            consentBlockedReason={
              policyConsentGuards.blockedReasons[0] ??
              "PolicyLens AI requires both Policy Document Intelligence and AI Advisory consents."
            }
            serviceMode={serviceMode}
            onSubmitTurn={handlePolicyLensAiTurn}
            onExecuteAction={handlePolicyLensAssistantAction}
            testIdPrefix="policylens-ai"
          />

          <section
            aria-label="Policy claim verifier"
            data-testid="policylens-claim-verifier"
            className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <h2 className="font-display text-xl font-medium text-foreground">
                  Claim Verifier
                </h2>
              </div>
              <p className="text-xs text-muted-foreground">
                Test any marketing bullet or verbal assurance against extracted wording.
                Unsupported promises return <strong>Unknown / Requires Human Review</strong>.
              </p>
            </div>

            {!policyConsentGuards.aiSummariesAndClaimChecksAllowed ? (
              <p className="rounded-xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-3 text-xs text-[var(--nsr-warning-text)]">
                Claim verification is paused until both{" "}
                <strong>policy_document_intelligence</strong> and <strong>ai_advisory</strong>{" "}
                consents are enabled above.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {sampleClaims.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={claimBusy}
                      onClick={() => void handleVerifyClaim(sample)}
                      className="rounded-full border border-border-interactive bg-surface px-2.5 py-1 text-left text-[11px] font-medium text-foreground hover:bg-elevated disabled:opacity-50"
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleVerifyClaim(claimInput);
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor="claim-verifier-input" className="sr-only">
                    Enter claim to verify against policy wording
                  </label>
                  <input
                    id="claim-verifier-input"
                    data-testid="claim-verifier-input"
                    type="text"
                    value={claimInput}
                    onChange={(e) => setClaimInput(e.target.value)}
                    placeholder="Check a claim (e.g., Does this cover job loss?)..."
                    className="h-10 flex-1 rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    data-testid="claim-verify-submit"
                    disabled={claimBusy || claimInput.trim().length < 5}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Verify</span>
                  </Button>
                </form>
              </>
            )}

            {capabilityFeedback.claimVerify.status === "error" ? (
              <p className="text-xs text-[var(--nsr-error-text)]">
                {capabilityFeedback.claimVerify.message}
              </p>
            ) : null}

            {/* Verified / Contradicted / Unknown Verdicts Feed */}
            <div className="space-y-2.5" data-testid="claim-verdicts-list">
              {doc.claims.map((claim) => (
                <article
                  key={claim.claimId}
                  data-testid={`claim-verdict-${claim.verdict}`}
                  className="rounded-xl border border-border bg-surface/85 p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <strong className="text-foreground">“{claim.claimText}”</strong>
                    <StatusBadge
                      tone={
                        claim.verdict === "supported"
                          ? "success"
                          : claim.verdict === "contradicted"
                            ? "error"
                            : "warning"
                      }
                    >
                      {claim.verdict === "supported" ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          <span>Supported</span>
                        </span>
                      ) : claim.verdict === "contradicted" ? (
                        <span className="inline-flex items-center gap-1">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          <span>Contradicted</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span>Unknown / Requires Review</span>
                        </span>
                      )}
                    </StatusBadge>
                  </div>

                  {claim.verbatimPolicyExcerpt ? (
                    <p className="rounded-lg border border-border/70 bg-card p-2 text-[11px] text-foreground">
                      <strong>Verbatim Excerpt:</strong> {claim.verbatimPolicyExcerpt}
                    </p>
                  ) : null}

                  <p className="leading-relaxed text-muted-foreground">{claim.aiExplanation}</p>
                </article>
              ))}
            </div>
          </section>

          {/* Human Advisor Review Escalation Panel */}
          <section
            aria-label="Flag document for human advisor review"
            data-testid="human-review-escalation"
            className="rounded-2xl border border-border bg-card/95 p-5 shadow-xs space-y-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
              <h2 className="font-display text-lg font-medium text-foreground">
                Flag Clause for Human Advisor Review
              </h2>
            </div>
            <p className="text-muted-foreground">
              Escalate ambiguous scans, missing conversion endorsements, or disputed claims for a
              licensed reviewer check.
            </p>
            <form onSubmit={handleFlagReview} className="space-y-2.5">
              <textarea
                rows={2}
                data-testid="human-review-reason-input"
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Note which clause or missing schedule needs manual review (min 8 chars)..."
                className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground placeholder:text-muted-foreground"
              />
              {capabilityFeedback.humanReview.status === "error" ? (
                <p className="text-[var(--nsr-error-text)]">
                  {capabilityFeedback.humanReview.message}
                </p>
              ) : null}
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={reviewBusy}
                data-testid="human-review-submit-btn"
              >
                {reviewBusy ? "Logging Request..." : "Request Human Review"}
              </Button>
            </form>

            {humanReviewReceipts
              .filter((r) => r.analysisId === doc.analysisId)
              .map((receipt) => (
                <div
                  key={receipt.ticketId}
                  data-testid="human-review-receipt"
                  className="rounded-xl border border-emerald-700/25 bg-[var(--nsr-success-bg)]/35 p-3 text-[11px] text-[var(--nsr-success-text)]"
                >
                  <strong>{receipt.status}:</strong> {receipt.message}
                </div>
              ))}
          </section>
        </div>
      </div>
    </div>
  );
}
