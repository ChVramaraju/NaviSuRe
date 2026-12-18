"use client";

import { Lock, Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useAppMessages, useIsHydrated } from "@/i18n/useAppMessages";
import { MultilingualVoiceControls } from "@/features/ai-assistant/components/MultilingualVoiceControls";
import { useMultilingualVoiceSession } from "@/features/ai-assistant/hooks/useMultilingualVoiceSession";
import { submitLiveAdvisorPortalTurn } from "@/features/ai-assistant/services/voiceApiClient";
import { cn } from "@/lib/cn";
import { MOCK_VOICE_STATUS } from "@/services/mock-data";
import { getServiceMode } from "@/services/service-provider";
import { detectAdvisorVoiceCapabilities } from "../services/advisorPortalAdapter";
import { useAdvisorPortalStore } from "../store/useAdvisorPortalStore";

type VoiceOrbState = "idle" | "listening" | "processing" | "speaking" | "muted";

export interface AdvisorVoiceExperienceProps {
  serviceMode?: "mock" | "live";
}

export function AdvisorVoiceExperience({ serviceMode }: AdvisorVoiceExperienceProps = {}) {
  const effectiveServiceMode = serviceMode ?? getServiceMode();
  const { locale, m } = useAppMessages();
  const hydrated = useIsHydrated();
  const capabilities = hydrated
    ? detectAdvisorVoiceCapabilities()
    : { speechRecognitionSupported: false, speechSynthesisSupported: false, mode: "text_fallback_preview" as const };

  const [mockOrbState, setMockOrbState] = useState<VoiceOrbState>("idle");
  const [busy, setBusy] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [draftTranscript, setDraftTranscript] = useState(
    "Summarize Aarav's consented gap focus and checklist for this evening's IST session.",
  );

  const voiceLogs = useAdvisorPortalStore((s) => s.voiceLogs);
  const recordVoiceSession = useAdvisorPortalStore((s) => s.recordVoiceSession);
  const sendAdvisorAiMessage = useAdvisorPortalStore((s) => s.sendAdvisorAiMessage);
  const appendLiveAdvisorAiTurn = useAdvisorPortalStore((s) => s.appendLiveAdvisorAiTurn);
  const activeAdvisorId = useAdvisorPortalStore((s) => s.activeAdvisorId);
  const appointments = useAdvisorPortalStore((s) => s.appointments);
  const selectedCustomerBriefApptId = useAdvisorPortalStore(
    (s) => s.selectedCustomerBriefApptId,
  );

  const selectedAppt = appointments.find(
    (a) => a.appointmentId === selectedCustomerBriefApptId && a.advisorId === activeAdvisorId,
  );

  const triggerBriefingRef = useRef<
    ((spokenText: string, spokenLocale?: SupportedLocale) => Promise<void>) | null
  >(null);

  const voiceSession = useMultilingualVoiceSession({
    serviceMode: effectiveServiceMode,
    locale,
    consentGranted: true,
    onTranscriptReady: async ({ transcript, detectedLocale }) => {
      setDraftTranscript(transcript);
      if (effectiveServiceMode === "live" && transcript.trim()) {
        await triggerBriefingRef.current?.(transcript, detectedLocale);
      }
    },
  });

  const handleTriggerBriefing = async (
    explicitText?: string,
    spokenLocale?: SupportedLocale,
  ) => {
    const textToRun = (explicitText ?? draftTranscript).trim();
    if (!textToRun || busy) return;
    setLiveError(null);

    if (effectiveServiceMode === "live") {
      setBusy(true);
      try {
        const activeLocale = spokenLocale ?? voiceSession.activeVoiceLocale ?? locale;
        const res = await submitLiveAdvisorPortalTurn({
          prompt: textToRun,
          locale,
          inputMode: "voice",
          autoDetectLanguage: true,
          detectedSpeechLocale: spokenLocale ?? activeLocale,
          appointmentId: selectedAppt?.appointmentId ?? null,
        });
        const replyLocale = res.responseLocale ?? res.locale ?? activeLocale;
        voiceSession.setActiveVoiceLocale(replyLocale);
        appendLiveAdvisorAiTurn({
          prompt: textToRun,
          assistantReply: res.assistantReply,
          inputMode: "voice",
          scopedAppointmentId: res.scopedAppointmentId || selectedAppt?.appointmentId || null,
          providerUsed: res.providerUsed,
        });
        recordVoiceSession({
          transcript: textToRun,
          assistantSummary: res.assistantReply,
          scopedCustomerLabel: selectedAppt?.customerDisplayName ?? null,
          mode: "text_fallback_preview",
        });
        if (voiceSession.autoSpeak) {
          void voiceSession.speakReply(res.assistantReply, replyLocale);
        }
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : "Advisor live voice briefing failed.");
      } finally {
        setBusy(false);
      }
      return;
    }

    setMockOrbState("processing");
    sendAdvisorAiMessage(textToRun, "voice");
    recordVoiceSession({
      transcript: textToRun,
      assistantSummary:
        "Generated Local Preview pre-call briefing grounded strictly in consented appointment context.",
      scopedCustomerLabel: selectedAppt?.customerDisplayName ?? null,
      mode: capabilities.mode,
    });
    setMockOrbState("speaking");
  };

  useEffect(() => {
    triggerBriefingRef.current = handleTriggerBriefing;
  });

  const orbState: VoiceOrbState =
    effectiveServiceMode === "live"
      ? busy || voiceSession.orbState === "processing"
        ? "processing"
        : voiceSession.orbState === "listening"
          ? "listening"
          : voiceSession.orbState === "speaking"
            ? "speaking"
            : voiceSession.orbState === "interrupted" || voiceSession.orbState === "unavailable"
              ? "muted"
              : "idle"
      : mockOrbState;

  return (
    <div data-testid="advisor-voice-page" className="space-y-6">
      <header className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <p className="text-[11px] font-semibold tracking-wider text-primary uppercase dark:text-accent">
          Isolated Voice Briefing Console ·{" "}
          {effectiveServiceMode === "live" ? m.voiceUi.liveVoiceBadge : "Compliance-Gated Telephony"}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-foreground">
          Advisor Voice Briefing & Hands-Free Prep
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          Prepare consultation checklists verbally or via text fallback inside the isolated Advisor
          session log. Never accesses customer voice recordings or private transcripts.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Expressive Voice Orb Console */}
        <section className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xs lg:col-span-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <div
              className={cn(
                "relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-[#D8B991]/70 bg-gradient-to-br from-[#713B4A] via-[#80617C] to-[#D8B991] text-[#FFFDFB] shadow-lg transition-transform duration-500",
                orbState === "listening" && "scale-105 ring-4 ring-[#D8B991]/40",
                orbState === "speaking" && "scale-105 ring-4 ring-primary/40",
                orbState === "muted" && "opacity-65 grayscale",
              )}
            >
              {orbState === "muted" ? (
                <MicOff className="h-9 w-9" aria-hidden="true" />
              ) : orbState === "speaking" ? (
                <Volume2 className="h-9 w-9" aria-hidden="true" />
              ) : (
                <Mic className="h-9 w-9" aria-hidden="true" />
              )}
            </div>

            <div>
              <p className="text-xs font-semibold tracking-wider text-primary uppercase dark:text-accent">
                Orb Status: {orbState}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {effectiveServiceMode === "live"
                  ? `${m.voiceUi.liveVoiceBadge} · Spoken preparation stays scoped to consented brief`
                  : hydrated
                    ? capabilities.speechRecognitionSupported
                      ? "Browser Web Speech preview available locally · Editable transcript below"
                      : "Web Speech unavailable in this browser — editable text briefing fallback active"
                    : "Initializing local audio capability check..."}
              </p>
            </div>

            <div className="w-full text-left">
              <MultilingualVoiceControls
                serviceMode={effectiveServiceMode}
                locale={locale}
                activeVoiceLocale={voiceSession.activeVoiceLocale}
                orbState={
                  effectiveServiceMode === "live"
                    ? busy
                      ? "generating"
                      : voiceSession.orbState
                    : mockOrbState === "muted"
                      ? "interrupted"
                      : mockOrbState
                }
                micLevel={voiceSession.micLevel}
                isSpeaking={voiceSession.isSpeaking}
                canReplay={voiceSession.canReplay}
                detectedLocaleNotice={voiceSession.detectedLocaleNotice}
                lastProviderMeta={voiceSession.lastProviderMeta}
                testIdPrefix="advisor-voice"
                onInterrupt={voiceSession.interruptSpeaking}
                onReplay={() => void voiceSession.replayLastReply()}
                onAcceptLocaleSwitch={voiceSession.acceptDetectedLocaleSwitch}
                onDismissLocaleSwitch={voiceSession.dismissDetectedLocaleSwitch}
              />
            </div>

            {liveError || voiceSession.errorMessage ? (
              <p
                role="status"
                data-testid="advisor-voice-error"
                className="text-xs text-[var(--nsr-warning-text)]"
              >
                {liveError ?? voiceSession.errorMessage}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                data-testid="advisor-voice-start-btn"
                onClick={() => {
                  if (effectiveServiceMode === "live") {
                    void voiceSession.toggleListening();
                  } else {
                    setMockOrbState("listening");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:bg-background"
              >
                <Mic className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
                <span>
                  {effectiveServiceMode === "live"
                    ? voiceSession.isRecording
                      ? m.voiceUi.micStop
                      : m.voiceUi.micStart
                    : "Start Local Voice Preview"}
                </span>
              </button>
              <button
                type="button"
                data-testid="advisor-voice-interrupt-btn-legacy"
                onClick={() => {
                  if (effectiveServiceMode === "live") {
                    voiceSession.stopListening();
                    voiceSession.interruptSpeaking();
                  } else {
                    setMockOrbState("muted");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3.5 py-2 text-xs font-medium text-foreground hover:bg-background"
              >
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{effectiveServiceMode === "live" ? m.voiceUi.stopSpeaking : "Mute / Interrupt"}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <label htmlFor="voice-transcript-draft" className="text-xs font-semibold text-foreground">
              Editable Briefing Transcript / Fallback Prompt
            </label>
            <textarea
              id="voice-transcript-draft"
              rows={3}
              value={draftTranscript}
              onChange={(e) => setDraftTranscript(e.target.value)}
              className="w-full rounded-xl border border-border-interactive bg-surface p-2.5 text-xs text-foreground"
            />
            <button
              type="button"
              disabled={busy}
              data-testid="log-voice-briefing-btn"
              onClick={() => void handleTriggerBriefing()}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {effectiveServiceMode === "live"
                ? "Generate Consented Live Voice Briefing"
                : "Generate Consented Voice Briefing Summary (Local Preview)"}
            </button>
          </div>
        </section>

        {/* Compliance Lock + Isolated Log */}
        <div className="space-y-6 lg:col-span-6">
          <section className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <PhoneOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>External Telephony & Compliance Lock</span>
            </div>
            <p className="leading-relaxed text-muted-foreground">
              {effectiveServiceMode === "live"
                ? "Browser Voice AI (Sarvam primary + Gemini fallback) is active for advisor preparation notes. External PSTN client telephony remains Compliance Locked (HTTP 423) until telecom/TRAI approval."
                : `${MOCK_VOICE_STATUS.statusMessage} Live inbound/outbound client calling remains locked until provider verification (complianceVerified === true).`}
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xs">
            <h2 className="font-display text-base font-semibold text-foreground">
              Isolated Advisor Voice Session Log ({voiceLogs.length})
            </h2>
            {voiceLogs.map((log) => (
              <article
                key={log.sessionId}
                className="space-y-1.5 rounded-xl border border-border bg-surface/75 p-3.5 text-xs"
              >
                <p className="font-semibold text-foreground">
                  {log.scopedCustomerLabel ?? "General Practice Briefing"}
                </p>
                <p className="text-muted-foreground">“{log.transcript}”</p>
                <p className="text-[11px] text-primary dark:text-accent">{log.assistantSummary}</p>
              </article>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
