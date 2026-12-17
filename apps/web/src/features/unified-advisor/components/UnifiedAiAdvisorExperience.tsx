"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  FileSearch,
  Lock,
  MessageSquarePlus,
  Mic,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Users,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import type { SupportedLocale } from "@navisure/shared-config";
import { useUiStore } from "@/stores/ui-store";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { AssistantVoiceOrb } from "@/features/ai-assistant/components/AssistantVoiceOrb";
import { MultilingualVoiceControls } from "@/features/ai-assistant/components/MultilingualVoiceControls";
import { useMultilingualVoiceSession } from "@/features/ai-assistant/hooks/useMultilingualVoiceSession";
import { getLiveApiBaseUrl } from "@/services/live-adapter";
import type {
  AssistantActionChip,
  AssistantConversationMessage,
} from "@/features/ai-assistant/model/aiAssistantTypes";
import { submitLiveAdvisorTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { formatDiscoveryCompactInr } from "@/features/insurance-discovery/utils/formatDiscoveryDisplay";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { countSharedFieldPopulation } from "@/features/onboarding/model/onboardingState";
import { MOCK_CALCULATION_RUN } from "@/services/mock-data";
import { generateUnifiedSupervisorReply } from "../services/unifiedSupervisorEngine";
import { useUnifiedAdvisorStore } from "../store/useUnifiedAdvisorStore";

export interface UnifiedAiAdvisorExperienceProps {
  serviceMode: "mock" | "live";
}

const STARTER_PROMPTS = [
  "Explain my HLV vs Needs Approach protection gap cleanly",
  "Why might pure term fit better than savings hybrid for my gap?",
  "How do FutureShield income shocks affect affordability?",
  "Can you analyze an uploaded policy PDF here?",
  "I want to speak with a human insurance advisor",
];

function createUnifiedMessageId(prefix: "u" | "a"): string {
  return `ua-${prefix}-${Date.now()}`;
}

export function UnifiedAiAdvisorExperience({
  serviceMode,
}: UnifiedAiAdvisorExperienceProps) {
  const { locale, m } = useAppMessages();
  const router = useRouter();

  const { consents, context, gatedDiscovery } = useHydratedDiscoveryContext({
    forceAuthenticatedCustomer: true,
  });

  const onboardingRecord = useOnboardingStore((s) => s.record);
  const { addressedCount, totalFields } = countSharedFieldPopulation(onboardingRecord);
  const financialRun = useFinancialIntelligenceStore((s) => s.activeRun);
  const { products, shortlistedProductIds, toggleShortlistProduct } =
    useInsuranceDiscoveryStore();
  const toggleConsentPurpose = useCustomerWorkspaceStore((s) => s.toggleConsentPurpose);

  const {
    threads,
    activeThreadId,
    isStreaming,
    lastError,
    createThread,
    selectThread,
    deleteThread,
    appendTurn,
    setStreaming,
    setError,
    clearActiveThread,
    setHandoffBrief,
    purgeOnConsentRevocation,
  } = useUnifiedAdvisorStore();

  const [input, setInput] = useState("");
  const [lastSubmittedQuestion, setLastSubmittedQuestion] = useState<string | null>(null);
  const [streamedWordsPreview, setStreamedWordsPreview] = useState<string | null>(null);

  // Handoff review panel
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [includeFinancialInHandoff, setIncludeFinancialInHandoff] = useState(true);
  const [includeShortlistInHandoff, setIncludeShortlistInHandoff] = useState(true);

  // Voice preferences & streaming state
  const voiceAutoSpeak = useUiStore((s) => s.voiceAutoSpeak);
  const streamTimerRef = useRef<number | null>(null);
  const abortedRef = useRef(false);
  const backendConvIdByThreadRef = useRef<Record<string, string>>({});
  const submitQueryRef = useRef<
    ((rawText: string, mode: "text" | "voice", spokenLocale?: SupportedLocale) => Promise<void>) | null
  >(null);

  const aiConsentGranted = Boolean(
    consents.find((c) => c.purpose === "ai_advisory")?.granted,
  );
  const financialConsentGranted = Boolean(
    consents.find((c) => c.purpose === "financial_analysis")?.granted,
  );
  const suitabilityConsentGranted = Boolean(
    consents.find((c) => c.purpose === "insurance_suitability_matching")?.granted,
  );

  const voiceSession = useMultilingualVoiceSession({
    serviceMode,
    locale,
    consentGranted: aiConsentGranted,
    autoSpeak: voiceAutoSpeak,
    onTranscriptReady: async ({ transcript, detectedLocale }) => {
      if (serviceMode === "live") {
        if (transcript.trim().length >= 2) {
          await submitQueryRef.current?.(transcript, "voice", detectedLocale);
        }
        return;
      }
      setInput(transcript);
    },
  });

  const effectiveFinancialRun = financialConsentGranted
    ? serviceMode === "live"
      ? financialRun
      : financialRun ?? MOCK_CALCULATION_RUN
    : null;

  const activeThread = useMemo(
    () => threads.find((t) => t.threadId === activeThreadId) ?? threads[0]!,
    [threads, activeThreadId],
  );

  // Immediately purge conversation history if ai_advisory is revoked
  useEffect(() => {
    if (!aiConsentGranted && threads.some((t) => t.messages.length > 0)) {
      purgeOnConsentRevocation();
    }
  }, [aiConsentGranted, threads, purgeOnConsentRevocation]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearTimeout(streamTimerRef.current);
    };
  }, []);

  const stopGeneration = () => {
    abortedRef.current = true;
    if (streamTimerRef.current) {
      window.clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setStreaming(false);
    setStreamedWordsPreview(null);
  };

  const submitQuery = useCallback(
    async (rawText: string, mode: "text" | "voice", spokenLocale?: SupportedLocale) => {
      const trimmed = rawText.trim();
      if (!trimmed || !aiConsentGranted || isStreaming) return;

      setError(null);
      setLastSubmittedQuestion(trimmed);
      abortedRef.current = false;
      setStreaming(true);

      const userMsg: AssistantConversationMessage = {
        messageId: createUnifiedMessageId("u"),
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
        inputMode: mode,
        dataOrigin: serviceMode === "mock" ? "simulated_local_preview" : "live_verified_llm",
      };

      if (serviceMode === "live") {
        const liveUrl = getLiveApiBaseUrl();
        if (!liveUrl) {
          setStreaming(false);
          setError(
            "Live LangGraph Supervisor endpoint is unconfigured. Local simulation is disabled in live mode.",
          );
          return;
        }
        try {
          const backendConvId =
            backendConvIdByThreadRef.current[activeThread.threadId] ??
            (/^[0-9a-f-]{36}$/i.test(activeThread.threadId)
              ? activeThread.threadId
              : undefined);
          const activeLocale =
            spokenLocale ?? voiceSession.activeVoiceLocale ?? useUiStore.getState().locale;
          const turnRes = await submitLiveAdvisorTurn({
            message: trimmed,
            locale: useUiStore.getState().locale,
            inputMode: mode,
            autoDetectLanguage: true,
            detectedSpeechLocale: spokenLocale ?? activeLocale,
            scope: "customer_advisor",
            conversationId: backendConvId,
          });
          if (turnRes.conversationId) {
            backendConvIdByThreadRef.current[activeThread.threadId] = turnRes.conversationId;
          }
          if (turnRes.responseLocale) {
            voiceSession.setActiveVoiceLocale(turnRes.responseLocale);
          }
          const liveReply: AssistantConversationMessage = {
            messageId: createUnifiedMessageId("a"),
            role: "assistant",
            content: turnRes.assistantReply,
            createdAt: new Date().toISOString(),
            inputMode: mode,
            responseLocale: turnRes.responseLocale,
            dataOrigin: "live_verified_llm",
            evidence: {
              verdictLabel: turnRes.requiresHumanReview
                ? "Unknown / Requires Review"
                : "Supported",
              verbatimQuotes: [],
              aiExplanationNote: `Supervisor routed via ${turnRes.selectedSpecialist} (${turnRes.toolName} · ${turnRes.providerUsed}).`,
              observationsOrConflicts: [],
              missingOrUnsupported: [],
            },
          };
          setStreamedWordsPreview(null);
          setStreaming(false);
          setInput("");
          const shortTitle = trimmed.length > 34 ? `${trimmed.slice(0, 34)}…` : trimmed;
          appendTurn(activeThread.threadId, userMsg, liveReply, shortTitle);
          if (mode === "voice" || voiceAutoSpeak) {
            void voiceSession.speakReply(
              liveReply.content,
              turnRes.responseLocale ?? activeLocale,
            );
          }
        } catch (err) {
          setStreaming(false);
          setError(err instanceof Error ? err.message : "Live AI advisor turn failed.");
        }
        return;
      }

    const reply = generateUnifiedSupervisorReply({
      question: trimmed,
      inputMode: mode,
      context,
      financialConsentGranted,
      latestFinancialRun: effectiveFinancialRun,
      evaluationRun: suitabilityConsentGranted ? gatedDiscovery.run : null,
      products,
      shortlistedIds: shortlistedProductIds,
    });

    // Brief streaming token-like reveal in Local Preview without sluggishness
    const words = reply.content.split(/\s+/);
    const midpoint = Math.max(4, Math.floor(words.length * 0.55));
    setStreamedWordsPreview(`${words.slice(0, midpoint).join(" ")} …`);

    await new Promise<void>((resolve) => {
      streamTimerRef.current = window.setTimeout(() => resolve(), 90);
    });

    if (abortedRef.current) {
      return;
    }

    setStreamedWordsPreview(null);
    setStreaming(false);
    setInput("");
    const shortTitle = trimmed.length > 34 ? `${trimmed.slice(0, 34)}…` : trimmed;
    appendTurn(activeThread.threadId, userMsg, reply, shortTitle);
    if (mode === "voice") {
      void voiceSession.speakReply(reply.content, locale);
    }
  },
    [
      activeThread.threadId,
      aiConsentGranted,
      appendTurn,
      context,
      effectiveFinancialRun,
      financialConsentGranted,
      gatedDiscovery.run,
      isStreaming,
      locale,
      products,
      serviceMode,
      setError,
      setStreaming,
      shortlistedProductIds,
      suitabilityConsentGranted,
      voiceAutoSpeak,
      voiceSession,
    ],
  );

  useEffect(() => {
    submitQueryRef.current = submitQuery;
  }, [submitQuery]);

  const handleActionChip = (action: AssistantActionChip) => {
    if (action.actionId === "ua-act-privacy") {
      router.push("/settings/privacy");
      return;
    }
    if (action.actionId === "ua-act-advisors") {
      setHandoffOpen(true);
      return;
    }
    if (action.type === "open_dossier" && action.productId) {
      router.push(`/products?plan=${action.productId}`);
      return;
    }
    if (action.type === "shortlist_plan" && action.productId) {
      if (!shortlistedProductIds.includes(action.productId)) {
        toggleShortlistProduct(action.productId);
      }
      return;
    }
    if (action.type === "remove_shortlist" && action.productId) {
      if (shortlistedProductIds.includes(action.productId)) {
        toggleShortlistProduct(action.productId);
      }
      return;
    }
    if (action.type === "open_compare") {
      router.push("/compare");
      return;
    }
    if (action.type === "open_policylens") {
      router.push("/policy-lens");
    }
  };

  const handleVoiceMicPress = () => {
    void voiceSession.toggleListening();
  };

  const handleConfirmAdvisorHandoff = () => {
    const gapText =
      includeFinancialInHandoff && effectiveFinancialRun
        ? `Estimated Gap ${formatDiscoveryCompactInr(effectiveFinancialRun.protectionGapInr)} (${serviceMode === "live" ? "Live Engine" : "Synthetic Fixture"}). `
        : "Customer declined sharing financial snapshot details. ";
    const shortlistText =
      includeShortlistInHandoff && shortlistedProductIds.length > 0
        ? `Shortlisted plans: ${shortlistedProductIds.join(", ")}. `
        : "No shortlisted plans shared. ";

    setHandoffBrief({
      summaryText: `AI Advisor Handoff Brief — ${gapText}${shortlistText}Active questions (${activeThread.messages.length} msgs) reviewed for human follow-up.`,
      includeFinancialSnapshot: includeFinancialInHandoff && financialConsentGranted,
      includeShortlist: includeShortlistInHandoff,
      createdAt: new Date().toISOString(),
    });
    setHandoffOpen(false);
    router.push("/advisors");
  };

  return (
    <div className="space-y-6 pb-12" data-testid="unified-ai-advisor-experience">
      <DiscoveryHeroBanner
        badgeLabel={m.aiAdvisor.badge}
        title={m.aiAdvisor.title}
        description={m.aiAdvisor.subtitle}
        imageSrc="/branding/customer-workspace/hero-unified-ai.jpg"
        imageAlt="Champagne-gold compass, glass lantern, and open guidance journal on warm ivory parchment"
        asideBadge={
          <StatusBadge tone={aiConsentGranted ? "success" : "warning"}>
            {aiConsentGranted ? "AI Advisory Granted" : "AI Consent Paused"}
          </StatusBadge>
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              data-testid="talk-to-human-advisor-cta"
              onClick={() => setHandoffOpen((prev) => !prev)}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.aiAdvisor.talkToHuman}</span>
            </Button>
            <Link
              href="/voice"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card"
            >
              <Mic className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{m.aiAdvisor.voiceConsole}</span>
            </Link>
          </>
        }
      />

      {/* Explicit Consent-Reviewed Human Advisor Handoff Card */}
      {handoffOpen ? (
        <section
          aria-label="Review context before connecting to a human advisor"
          data-testid="advisor-handoff-review-card"
          className="rounded-2xl border border-[#713B4A]/45 bg-card p-5 shadow-md text-xs space-y-3 dark:border-[#D8B991]/45"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-medium text-foreground">
              Review Context Before Human Advisor Handoff
            </h2>
            <StatusBadge tone="accent">Customer Controlled Sharing</StatusBadge>
          </div>
          <p className="text-muted-foreground">
            Choose what optional summary context to carry forward to `/advisors`. PolicyLens
            documents remain private and are never included here automatically.
          </p>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="checkbox"
                checked={includeFinancialInHandoff && financialConsentGranted}
                disabled={!financialConsentGranted}
                onChange={(e) => setIncludeFinancialInHandoff(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>
                Share Needs Gap Summary{" "}
                {!financialConsentGranted ? "(Unavailable: financial_analysis paused)" : ""}
              </span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="checkbox"
                checked={includeShortlistInHandoff}
                onChange={(e) => setIncludeShortlistInHandoff(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Share Shortlisted Plans ({shortlistedProductIds.length})</span>
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setHandoffOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="confirm-advisor-handoff-btn"
              onClick={handleConfirmAdvisorHandoff}
            >
              <span>Continue to Advisors (/advisors)</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </section>
      ) : null}

      {/* Context Hydration Indicator Chips (Strictly Authorized Only) */}
      <section
        aria-label="Authorized context indicators"
        data-testid="unified-ai-context-chips"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/90 p-3.5 text-xs"
      >
        <span className="font-semibold text-foreground">Active Context:</span>
        <StatusBadge tone="neutral">
          Onboarding{" "}
          {addressedCount > 0
            ? `${addressedCount}/${totalFields}`
            : serviceMode === "live"
              ? "In Progress"
              : "Synthetic Baseline"}
        </StatusBadge>
        <StatusBadge tone={financialConsentGranted ? "success" : "warning"}>
          {financialConsentGranted && effectiveFinancialRun
            ? `Protection Gap ${formatDiscoveryCompactInr(effectiveFinancialRun.protectionGapInr)}`
            : "Financial Context Paused"}
        </StatusBadge>
        <StatusBadge tone={suitabilityConsentGranted ? "success" : "warning"}>
          {suitabilityConsentGranted
            ? `Suitability Active (${products.length} ${serviceMode === "live" ? "Catalog Plans" : "Demo Plans"})`
            : "Suitability Paused"}
        </StatusBadge>
        <StatusBadge tone="neutral">Shortlist: {shortlistedProductIds.length}/4</StatusBadge>
        <StatusBadge tone="info">PolicyLens Isolated (/policy-lens)</StatusBadge>
      </section>

      {!aiConsentGranted ? (
        <section
          data-testid="unified-ai-consent-gate"
          className="rounded-3xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-6 text-xs space-y-3"
        >
          <p className="flex items-center gap-2 font-semibold text-[var(--nsr-warning-text)]">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Unified AI Advisor Paused Pending AI Advisory Consent</span>
          </p>
          <p className="text-foreground/90">
            NaviSuRe never inspects your context or stores AI turns while `ai_advisory` consent is
            off. Grant consent below or in Privacy &amp; Consent to start or resume advisory
            conversations.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              data-testid="grant-unified-ai-consent-btn"
              onClick={() => toggleConsentPurpose("ai_advisory")}
            >
              Grant AI Advisory Consent
            </Button>
            <Link
              href="/settings/privacy"
              className="inline-flex items-center rounded-xl border border-border-interactive bg-card px-3 py-1.5 font-semibold text-foreground"
            >
              Open Privacy Settings
            </Link>
          </div>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Conversation History Sidebar */}
          <aside
            aria-label="Conversation history"
            className="space-y-3 rounded-3xl border border-border bg-card/95 p-4 shadow-xs lg:col-span-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-foreground">
                Conversations ({threads.length})
              </h2>
              <Button
                type="button"
                size="sm"
                data-testid="unified-ai-new-chat-btn"
                onClick={() => createThread()}
              >
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.aiAdvisor.newChat}</span>
              </Button>
            </div>

            <ul className="space-y-2" data-testid="unified-ai-thread-list">
              {threads.map((t) => {
                const isSelected = t.threadId === activeThread.threadId;
                return (
                  <li
                    key={t.threadId}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/10 dark:border-accent dark:bg-accent/15"
                        : "border-border bg-surface/80 hover:bg-elevated"
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`thread-select-${t.threadId}`}
                      onClick={() => selectThread(t.threadId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-semibold text-foreground">{t.title}</p>
                      <p className="text-[10.5px] text-muted-foreground">
                        {t.messages.length} msgs · {new Date(t.updatedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}
                      </p>
                    </button>
                    {threads.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`Delete thread ${t.title}`}
                        onClick={() => deleteThread(t.threadId)}
                        className="rounded p-1 text-muted-foreground hover:text-[var(--nsr-error-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="rounded-xl border border-border bg-surface/80 p-3 text-[11px] text-muted-foreground space-y-1.5">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>Strict Domain Isolation</span>
              </p>
              <p>
                Private document clauses stay exclusively inside PolicyLens AI. Arithmetic comes
                solely from the Python Financial Engine / F3 fixtures.
              </p>
            </div>
          </aside>

          {/* Right: Main Multi-Turn Conversation Workspace */}
          <section
            aria-label="Unified AI conversation workspace"
            className="flex flex-col gap-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="font-display text-xl font-medium text-foreground">
                  {activeThread.title}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {serviceMode === "mock"
                    ? "Simulated Local Preview Supervisor (LangGraph Stage 7 pending)"
                    : "Live Supervisor Stream"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeThread.messages.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid="unified-ai-clear-btn"
                    onClick={clearActiveThread}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{m.aiAdvisor.clearThread}</span>
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Suggested Starters */}
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => void submitQuery(prompt, "text")}
                  className="rounded-full border border-border-interactive bg-surface px-2.5 py-1 text-left text-[11px] font-medium text-foreground hover:bg-elevated disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Messages Feed */}
            <div
              data-testid="unified-ai-messages-feed"
              className="min-h-[260px] max-h-[440px] space-y-3 overflow-y-auto rounded-2xl border border-border bg-surface/75 p-4 text-xs"
            >
              {activeThread.messages.length === 0 && !streamedWordsPreview ? (
                <div className="space-y-2 py-6 text-center text-muted-foreground">
                  <Sparkles className="mx-auto h-6 w-6 text-primary dark:text-accent" aria-hidden="true" />
                  <p className="font-semibold text-foreground">
                    Ask anything across your protection journey
                  </p>
                  <p className="mx-auto max-w-md">
                    I inspect your consented onboarding &amp; F3 data, explain deterministic product
                    eligibility, and help shortlist, compare, or connect with an advisor.
                  </p>
                </div>
              ) : (
                activeThread.messages.map((msg) => (
                  <article
                    key={msg.messageId}
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      msg.role === "user"
                        ? "ml-6 border-[#713B4A]/35 bg-[#713B4A]/10 dark:border-[#D8B991]/35 dark:bg-[#9E566A]/15"
                        : "mr-6 border-border bg-card shadow-xs"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {msg.role === "user"
                          ? `You (${msg.inputMode === "voice" ? "Voice" : "Text"})`
                          : "NaviSuRe Unified AI"}
                      </span>
                      <span>{new Date(msg.createdAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                    </div>
                    <p className="leading-relaxed text-foreground">{msg.content}</p>
                    {msg.actions && msg.actions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.actions.map((act) => (
                          <button
                            key={act.actionId}
                            type="button"
                            data-testid={`unified-action-${act.actionId}`}
                            onClick={() => handleActionChip(act)}
                            className="inline-flex items-center gap-1 rounded-lg border border-border-interactive bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-elevated dark:text-accent"
                          >
                            <span>{act.label}</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))
              )}

              {streamedWordsPreview ? (
                <div
                  role="status"
                  data-testid="unified-ai-streaming-bubble"
                  className="mr-6 rounded-2xl border border-[#D8B991]/45 bg-card p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">NaviSuRe Unified AI</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      data-testid="unified-ai-stop-btn"
                      onClick={stopGeneration}
                    >
                      <Square className="h-3 w-3" aria-hidden="true" />
                      <span>Stop</span>
                    </Button>
                  </div>
                  <p className="leading-relaxed text-foreground">{streamedWordsPreview}</p>
                </div>
              ) : null}
            </div>

            {lastError ? (
              <div
                role="alert"
                data-testid="unified-ai-error-banner"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-interactive bg-[var(--nsr-error-bg)] p-3 text-xs text-[var(--nsr-error-text)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{lastError}</span>
                </span>
                {lastSubmittedQuestion ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void submitQuery(lastSubmittedQuestion, "text")}
                  >
                    Retry
                  </Button>
                ) : null}
              </div>
            ) : null}

            <MultilingualVoiceControls
              serviceMode={serviceMode}
              locale={locale}
              activeVoiceLocale={voiceSession.activeVoiceLocale}
              orbState={isStreaming ? "generating" : voiceSession.orbState}
              micLevel={voiceSession.micLevel}
              isSpeaking={voiceSession.isSpeaking}
              canReplay={voiceSession.canReplay}
              detectedLocaleNotice={voiceSession.detectedLocaleNotice}
              lastProviderMeta={voiceSession.lastProviderMeta}
              testIdPrefix="unified-ai"
              onInterrupt={voiceSession.interruptSpeaking}
              onReplay={() => void voiceSession.replayLastReply()}
              onAcceptLocaleSwitch={voiceSession.acceptDetectedLocaleSwitch}
              onDismissLocaleSwitch={voiceSession.dismissDetectedLocaleSwitch}
            />

            {voiceSession.errorMessage ? (
              <p
                role="status"
                data-testid="unified-ai-voice-error"
                className="text-[11px] text-[var(--nsr-warning-text)]"
              >
                {voiceSession.errorMessage}
              </p>
            ) : null}

            {/* Composer + Voice Orb */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuery(input, "text");
              }}
              className="flex flex-wrap items-center gap-2.5"
            >
              <AssistantVoiceOrb
                orbState={isStreaming ? "generating" : voiceSession.orbState}
                personaTitle="Unified NaviSuRe AI"
                onPress={handleVoiceMicPress}
                compact
              />
              <label htmlFor="unified-ai-input" className="sr-only">
                Ask NaviSuRe Unified AI
              </label>
              <input
                id="unified-ai-input"
                data-testid="unified-ai-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about protection gaps, plan suitability, FutureShield, or advisors..."
                className="h-11 min-w-[200px] flex-1 rounded-xl border border-border-interactive bg-surface px-3.5 text-xs text-foreground placeholder:text-muted-foreground"
              />
              <Button
                type="submit"
                disabled={isStreaming || input.trim().length < 2}
                data-testid="unified-ai-submit"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{m.aiAdvisor.sendBtn}</span>
              </Button>
            </form>

            {/* Quick Contextual Links */}
            <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
              <Link href="/needs-analysis" className="inline-flex items-center gap-1 hover:text-foreground">
                <Compass className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>{m.financial.navNeeds}</span>
              </Link>
              <Link href="/recommendations" className="inline-flex items-center gap-1 hover:text-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>{m.discovery.navRecommendations}</span>
              </Link>
              <Link href="/policy-lens" className="inline-flex items-center gap-1 hover:text-foreground">
                <FileSearch className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>{m.discovery.navPolicyLens}</span>
              </Link>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
