"use client";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Info,
  Keyboard,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { MultilingualVoiceControls } from "@/features/ai-assistant/components/MultilingualVoiceControls";
import { extractLiveOnboardingVoiceTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { getServiceMode } from "@/services/service-provider";
import {
  buildContextAwareFollowUp,
  extractOnboardingCandidates,
  type PendingExtractionCandidate,
} from "../ai/mockExtractionAdapter";
import {
  getCategoryMeta,
  ONBOARDING_CATEGORIES,
  type ConversationMessage,
  type ExtractionProvenanceRecord,
  type OnboardingBackendReadiness,
  type OnboardingCategoryKey,
  type SharedOnboardingRecord,
} from "../model/onboardingState";
import { useOnboardingVoice, type VoiceState } from "../voice/useOnboardingVoice";
import { NaviSuReVoiceOrb } from "./NaviSuReVoiceOrb";

export interface ConversationalOnboardingShellProps {
  serviceMode?: "mock" | "live";
  activeCategory: OnboardingCategoryKey;
  readiness: OnboardingBackendReadiness;
  record: SharedOnboardingRecord;
  transcript: ConversationMessage[];
  extractions: ExtractionProvenanceRecord[];
  pendingExtractions: PendingExtractionCandidate[];
  addressedCount: number;
  totalFields: number;
  onSelectCategory: (category: OnboardingCategoryKey) => void;
  onAppendTurn: (
    speaker: ConversationMessage["speaker"],
    text: string,
    options?: { inputChannel?: "text" | "voice"; targetCategory?: OnboardingCategoryKey },
  ) => void;
  onQueuePendingExtractions: (candidates: PendingExtractionCandidate[]) => void;
  onConfirmExtraction: (candidateId: string, allowReplaceManual?: boolean) => void;
  onDismissExtraction: (candidateId: string) => void;
  onBackToWelcome: () => void;
  onSwitchToManual: () => void;
  onOpenSharedReview: () => void;
}

const VOICE_BADGE_MAP: Record<
  VoiceState,
  { tone: "neutral" | "success" | "warning" | "error"; label: string }
> = {
  idle: { tone: "neutral", label: "Mic Off" },
  listening: { tone: "success", label: "Listening" },
  processing: { tone: "info" as "neutral", label: "Processing" },
  responding: { tone: "accent" as "neutral", label: "Responding" },
  permission_denied: { tone: "warning", label: "Permission Denied" },
  provider_unavailable: { tone: "warning", label: "Unavailable" },
  error: { tone: "error", label: "Voice Issue" },
};

const TOPIC_PROMPTS: Record<OnboardingCategoryKey, string> = {
  personal:
    "Tell us in your own words — how should we address you, your city, and what kind of work you do?",
  family:
    "Who relies on your income or support today — such as a spouse, children, or parents?",
  responsibilities:
    "What does your typical monthly income and household spending look like in INR, including any loans?",
  protection:
    "Do you already hold an individual or employer life policy, or is your current cover unknown?",
};

function getAdaptivePrompt(
  activeCategory: OnboardingCategoryKey,
  record: SharedOnboardingRecord,
): string {
  if (activeCategory === "personal") {
    if (record.personal.fullName.status === "known" && record.personal.cityAndLocation.status === "known") {
      return `Thank you, ${record.personal.fullName.value}. Whenever ready, share your occupation or move smoothly into Family & Dependents.`;
    }
    return "Tell us in your own words — how should we address you, your city, and what kind of work you do?";
  }
  if (activeCategory === "family") {
    if (record.family.dependentCount.status === "zero") {
      return "We have noted 0 dependents. Is there anything else about your marital status you would like to update?";
    }
    if (record.family.maritalStatus.status === "known") {
      return "Got it. Who depends on you financially (such as spouse, child, or parents), and is your support primary or partial?";
    }
    return "Who relies on your income or support today — such as a spouse, children, or parents?";
  }
  if (activeCategory === "responsibilities") {
    if (record.responsibilities.approximateMonthlyIncomeInr.status !== "not_provided") {
      return "Income details are saved. What do monthly household expenses, active loans, or upcoming family goals look like?";
    }
    return TOPIC_PROMPTS.responsibilities;
  }
  if (activeCategory === "protection") {
    if (record.protection.hasEmployerLifeInsurance.value === true && record.protection.approximateCoverageAmountInr.status === "unknown") {
      return "Employer cover is noted with an Unknown amount — do you also hold any personal policy, or would you like to review now?";
    }
    return TOPIC_PROMPTS.protection;
  }
  return TOPIC_PROMPTS[activeCategory];
}

export function ConversationalOnboardingShell({
  serviceMode,
  activeCategory,
  readiness,
  record,
  transcript,
  extractions,
  pendingExtractions,
  addressedCount,
  totalFields,
  onSelectCategory,
  onAppendTurn,
  onQueuePendingExtractions,
  onConfirmExtraction,
  onDismissExtraction,
  onBackToWelcome,
  onSwitchToManual,
  onOpenSharedReview,
}: ConversationalOnboardingShellProps) {
  const effectiveServiceMode = serviceMode ?? getServiceMode();
  const { locale, m } = useAppMessages();
  const [showTypedFallback, setShowTypedFallback] = useState(false);
  const [typedReply, setTypedReply] = useState("");

  const currentMeta = getCategoryMeta(activeCategory);

  const recordCustomerTurnAndBuildReply = useCallback(
    (
      text: string,
      channel: "text" | "voice",
      spokenLocale?: SupportedLocale,
    ): (() =>
      | string
      | { reply: string; responseLocale?: SupportedLocale }
      | Promise<string | { reply: string; responseLocale?: SupportedLocale }>) => {
      onAppendTurn("customer", text, {
        inputChannel: channel,
        targetCategory: activeCategory,
      });

      if (effectiveServiceMode === "live") {
        return async () => {
          const liveRes = await extractLiveOnboardingVoiceTurn({
            transcript: text,
            locale,
            inputMode: channel,
            autoDetectLanguage: true,
            detectedSpeechLocale: spokenLocale,
            activeCategory,
            existingRecord: record as unknown as Record<string, unknown>,
          });
          if (liveRes.candidates.length > 0) {
            const mapped: PendingExtractionCandidate[] = liveRes.candidates.map((cand, idx) => ({
              id: `ext-live-${Date.now()}-${idx}-${cand.fieldKey}`,
              category: cand.category,
              fieldKey: cand.fieldKey,
              fieldLabel: cand.fieldLabel,
              value: cand.value,
              status: cand.status,
              extractedDisplay: cand.extractedDisplay,
              sourceUtterance: text,
              confidence: cand.confidence,
              conflictsWithManual: cand.conflictsWithManual,
              existingManualDisplay: cand.existingManualDisplay ?? undefined,
            }));
            onQueuePendingExtractions(mapped);
          }
          onAppendTurn("assistant", liveRes.assistantReply, {
            targetCategory: activeCategory,
          });
          return {
            reply: liveRes.assistantReply,
            responseLocale: liveRes.responseLocale ?? liveRes.locale,
          };
        };
      }

      const candidates = extractOnboardingCandidates(text, record);
      if (candidates.length > 0) {
        onQueuePendingExtractions(candidates);
      }

      return () => {
        const reply = buildContextAwareFollowUp(activeCategory, record, candidates);
        onAppendTurn("assistant", reply, {
          targetCategory: activeCategory,
        });
        return reply;
      };
    },
    [activeCategory, effectiveServiceMode, locale, onAppendTurn, onQueuePendingExtractions, record],
  );

  const voice = useOnboardingVoice({
    serviceMode: effectiveServiceMode,
    onFinalTranscript: (spoken, detectedLocale) => {
      const prepareReply = recordCustomerTurnAndBuildReply(spoken, "voice", detectedLocale);
      voice.markProcessingThenResponding(prepareReply);
    },
  });

  const handleToggleMicrophone = () => {
    if (voice.voiceState === "listening") {
      voice.stopListening();
    } else {
      voice.startListening();
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = typedReply.trim();
    if (!cleaned) return;
    setTypedReply("");
    const prepareReply = recordCustomerTurnAndBuildReply(cleaned, "text");
    voice.markProcessingThenResponding(prepareReply);
  };

  const catTitleMap: Record<OnboardingCategoryKey, string> = {
    personal: m.onboarding.catA,
    family: m.onboarding.catB,
    responsibilities: m.onboarding.catC,
    protection: m.onboarding.catD,
  };
  const voiceMeta = VOICE_BADGE_MAP[voice.voiceState];

  return (
    <section
      aria-labelledby="conversational-onboarding-title"
      data-testid="conversational-onboarding-shell"
      className="mx-auto max-w-6xl space-y-5"
    >
      {/* Top Mode & Shared Convergence Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/90 px-4 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onBackToWelcome}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Back to Choice Board" : m.common.back}</span>
          </Button>
          <StatusBadge tone="accent">{m.onboarding.voiceModeTitle}</StatusBadge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSwitchToManual}
            data-testid="switch-to-manual-mode"
          >
            <FileText className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
            <span>{locale === "en" ? "Switch to Guided Forms" : m.onboarding.textModeTitle}</span>
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenSharedReview}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "en" ? "Shared Review Panel" : m.onboarding.reviewTitle}</span>
          </Button>
        </div>
      </div>

      {/* Category Awareness Bar */}
      <nav aria-label="Conversation topic focus" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ONBOARDING_CATEGORIES.map((category) => {
          const isCurrent = category.key === activeCategory;
          return (
            <button
              key={category.key}
              type="button"
              onClick={() => onSelectCategory(category.key)}
              aria-current={isCurrent ? "step" : undefined}
              className={`rounded-xl border px-3 py-2 text-left text-xs backdrop-blur-xs transition-colors ${
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border bg-surface/90 text-muted-foreground hover:bg-elevated hover:text-foreground"
              }`}
            >
              <span className="block font-semibold">
                {category.code}. {locale === "en" ? category.shortTitle : catTitleMap[category.key]}
              </span>
              <span className="mt-0.5 block opacity-85">
                {isCurrent ? "Current Focus" : "Shared Topic"}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Voice-First Centerpiece + Secondary Transcript Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* PRIMARY STAGE: Intelligent Assistant Orb & Voice Controls */}
        <Card className="relative overflow-hidden border-border-interactive/80 bg-card/90 backdrop-blur-md lg:col-span-7">
          <CardHeader className="space-y-2.5 border-b border-border/80 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-accent">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>NaviSuRe Voice Assistant</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={effectiveServiceMode === "live" || readiness.aiGatewayConfigured ? "accent" : "warning"}>
                  {effectiveServiceMode === "live"
                    ? m.voiceUi.liveVoiceBadge
                    : readiness.aiGatewayConfigured
                      ? "Live AI Connected"
                      : "Local Preview (No Live Gemini/Voice)"}
                </StatusBadge>
                <StatusBadge
                  tone={
                    voice.voiceState === "listening"
                      ? "success"
                      : voice.voiceState === "permission_denied" ||
                          voice.voiceState === "provider_unavailable"
                        ? "warning"
                        : voice.voiceState === "error"
                          ? "error"
                          : "neutral"
                  }
                  data-testid="voice-state-badge"
                >
                  {voiceMeta.label}
                </StatusBadge>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {currentMeta.code} · {catTitleMap[activeCategory]}
              </p>
              <h1
                id="conversational-onboarding-title"
                className="font-display text-xl font-medium leading-snug text-foreground sm:text-2xl"
              >
                {getAdaptivePrompt(activeCategory, record)}
              </h1>
            </div>
          </CardHeader>

          <CardContent
            data-testid="voice-control-panel"
            className="flex flex-col items-center space-y-5 px-5 py-6 sm:px-8"
          >
            {/* Central Animated Sound-Wave / Audio Orb */}
            <NaviSuReVoiceOrb
              voiceState={voice.voiceState}
              onToggleMicrophone={handleToggleMicrophone}
            />

            {/* Primary Explicit Microphone Control Row */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {voice.voiceState === "listening" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={voice.stopListening}
                  data-testid="voice-stop-button"
                >
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>Stop Microphone</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  onClick={voice.startListening}
                  data-testid="voice-start-button"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Start Speaking</span>
                </Button>
              )}

              <button
                type="button"
                aria-pressed={voice.ttsEnabled}
                onClick={() => voice.setTtsEnabled(!voice.ttsEnabled)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-border-interactive bg-surface/90 px-3.5 text-xs font-medium text-foreground hover:bg-elevated"
              >
                {voice.ttsEnabled ? (
                  <Volume2
                    className="h-4 w-4 text-primary dark:text-accent"
                    aria-hidden="true"
                  />
                ) : (
                  <VolumeX className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
                <span>Voice Replies: {voice.ttsEnabled ? "On" : "Off"}</span>
              </button>
            </div>

            <div className="w-full">
              <MultilingualVoiceControls
                serviceMode={effectiveServiceMode}
                locale={locale}
                activeVoiceLocale={voice.activeVoiceLocale}
                orbState={
                  voice.voiceState === "listening"
                    ? "listening"
                    : voice.voiceState === "processing"
                      ? "processing"
                      : voice.voiceState === "responding"
                        ? "speaking"
                        : voice.voiceState === "provider_unavailable" ||
                            voice.voiceState === "permission_denied"
                          ? "unavailable"
                          : voice.voiceState === "error"
                            ? "error"
                            : "idle"
                }
                micLevel={voice.micLevel}
                isSpeaking={voice.voiceState === "responding"}
                canReplay={voice.canReplay}
                detectedLocaleNotice={voice.detectedLocaleNotice}
                lastProviderMeta={voice.lastProviderMeta}
                testIdPrefix="onboarding-voice"
                onInterrupt={voice.interruptSpeaking}
                onReplay={() => void voice.replayLastReply()}
                onAcceptLocaleSwitch={voice.acceptDetectedLocaleSwitch}
                onDismissLocaleSwitch={voice.dismissDetectedLocaleSwitch}
              />
            </div>

            {/* Honest Status / Permission / Provider Banner */}
            <div
              role={
                voice.voiceState === "permission_denied" || voice.voiceState === "error"
                  ? "alert"
                  : "status"
              }
              aria-live="polite"
              data-testid="voice-status-message"
              className="flex w-full items-start gap-2.5 rounded-xl border border-border bg-surface/90 px-3.5 py-2.5 text-xs text-foreground"
            >
              {voice.voiceState === "permission_denied" || voice.voiceState === "error" ? (
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nsr-warning-text)]"
                  aria-hidden="true"
                />
              ) : (
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-accent"
                  aria-hidden="true"
                />
              )}
              <p className="leading-relaxed">
                {voice.statusMessage}
                {voice.interimTranscript ? ` ("${voice.interimTranscript}")` : ""}
              </p>
            </div>

            {/* Discreet Optional Typed Fallback Toggle (Secondary to Voice) */}
            <div className="w-full border-t border-border/80 pt-3.5 text-center">
              <button
                type="button"
                aria-expanded={showTypedFallback}
                aria-controls="optional-typed-fallback"
                onClick={() => setShowTypedFallback((prev) => !prev)}
                data-testid="toggle-typed-fallback"
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-primary hover:bg-surface dark:text-accent"
              >
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showTypedFallback ? "Hide typed input · Return to voice" : "Prefer typing? Type instead"}</span>
                {showTypedFallback ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              {showTypedFallback ? (
                <form
                  id="optional-typed-fallback"
                  onSubmit={handleFormSubmit}
                  className="mt-3 space-y-2 text-left"
                >
                  <label
                    htmlFor="conversational-text-input"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Optional typed answer (updates the same session &amp; shared record)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="conversational-text-input"
                      type="text"
                      value={typedReply}
                      onChange={(e) => setTypedReply(e.target.value)}
                      placeholder={`Type about ${currentMeta.shortTitle.toLowerCase()}...`}
                      className="h-10 flex-1 rounded-lg border border-border-interactive bg-surface px-3 text-sm text-foreground placeholder:text-muted-foreground"
                    />
                    <Button type="submit" size="md" className="shrink-0">
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Send</span>
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>

            {/* Quiet Safeguard State Inspector for Local Preview QA */}
            <div className="flex w-full flex-wrap items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="mr-1">Inspect voice states:</span>
              {(
                [
                  ["idle", "Idle"],
                  ["listening", "Listening"],
                  ["processing", "Processing"],
                  ["responding", "Responding"],
                  ["permission_denied", "Permission Denied"],
                  ["provider_unavailable", "Provider Unavailable"],
                ] as const
              ).map(([stateKey, label]) => (
                <button
                  key={stateKey}
                  type="button"
                  onClick={() => voice.simulateVoiceState(stateKey)}
                  className={`rounded border px-2 py-0.5 transition-colors ${
                    voice.voiceState === stateKey
                      ? "border-primary bg-elevated font-semibold text-foreground dark:border-accent"
                      : "border-border bg-surface/80 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* SECONDARY COLUMN: Editorial Session Notes + Shared Structured Record */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Visually Secondary Editorial Transcript (No chat bubbles) */}
          <Card className="bg-surface/88 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Captured Conversation Log
                </CardTitle>
                <span className="text-[11px] text-muted-foreground">
                  {transcript.length} {transcript.length === 1 ? "note" : "notes"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Secondary log of spoken or typed turns awaiting F4-B/C field confirmation.
              </p>
            </CardHeader>
            <CardContent className="pt-2">
              <div
                role="log"
                tabIndex={0}
                aria-label="Onboarding conversation transcript"
                data-testid="conversation-transcript"
                className="max-h-60 space-y-3 overflow-y-auto pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nsr-focus-ring)]"
              >
                {transcript.map((item) => {
                  const isCustomer = item.speaker === "customer";
                  return (
                    <div
                      key={item.id}
                      className={`border-l-2 py-0.5 pl-3 text-xs leading-relaxed ${
                        isCustomer
                          ? "border-primary text-foreground dark:border-accent"
                          : "border-border-interactive/60 text-muted-foreground"
                      }`}
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {isCustomer
                          ? `You · ${item.inputChannel === "voice" ? "Spoken" : "Typed"}`
                          : "NaviSuRe Assistant"}
                      </p>
                      <p className={`mt-0.5 ${isCustomer ? "font-medium text-foreground" : ""}`}>
                        {item.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Shared Record Population & Voice Privacy Card */}
          <Card className="bg-surface/88 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Shared Structured Record
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-border bg-card/85 px-3 py-2">
                <span className="text-muted-foreground">Shared profile progress</span>
                <span className="font-semibold text-foreground">
                  {addressedCount} / {totalFields} fields
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-card/85 px-3 py-2">
                <span className="text-muted-foreground">AI extractions confirmed</span>
                <span className="font-semibold text-foreground">{extractions.length}</span>
              </div>

              {/* Isolated Mock Extractor Customer Confirmation Queue */}
              {pendingExtractions.length > 0 ? (
                <div
                  data-testid="pending-extractions-tray"
                  className="space-y-2.5 rounded-xl border border-border-interactive bg-card p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-semibold text-foreground">
                      Confirm Extracted Details ({pendingExtractions.length})
                    </span>
                    <StatusBadge tone="warning">Mock Extractor · Review First</StatusBadge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Suggested values require your explicit confirmation before saving into your
                    shared onboarding record.
                  </p>
                  <ul className="space-y-2">
                    {pendingExtractions.map((cand) => (
                      <li
                        key={cand.id}
                        className="space-y-1.5 rounded-lg border border-border bg-surface p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-foreground">{cand.fieldLabel}</span>
                          <StatusBadge
                            tone={cand.status === "unknown" || cand.status === "zero" ? "warning" : "info"}
                          >
                            {cand.extractedDisplay}
                          </StatusBadge>
                        </div>
                        {cand.conflictsWithManual ? (
                          <p className="text-[11px] text-[var(--nsr-warning-text)]">
                            Conflict with saved manual answer ({cand.existingManualDisplay}). Your
                            manual entry stays protected unless you replace it.
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              onConfirmExtraction(cand.id, cand.conflictsWithManual)
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {cand.conflictsWithManual ? "Replace Saved Value" : "Accept into Record"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissExtraction(cand.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                            <span>Dismiss</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <ul className="space-y-1 text-muted-foreground">
                <li>• Microphone activates only on explicit click</li>
                <li>• No hidden recording or raw audio saved</li>
                <li>• Manual Review Panel confirmation required</li>
              </ul>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={onOpenSharedReview}
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Preview Identical Review Panel</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
