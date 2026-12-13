"use client";

import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAppMessages } from "@/i18n/useAppMessages";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { AssistantVoiceOrb } from "@/features/ai-assistant/components/AssistantVoiceOrb";
import {
  detectVoiceCapabilities,
  speechRecognitionAdapter,
  speechSynthesisAdapter,
  type SpeechCaptureSession,
} from "@/features/ai-assistant/services/voiceServiceAdapters";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useFinancialIntelligenceStore } from "@/features/financial-intelligence/store/useFinancialIntelligenceStore";
import { DiscoveryHeroBanner } from "@/features/insurance-discovery/components/DiscoveryHeroBanner";
import { useHydratedDiscoveryContext } from "@/features/insurance-discovery/hooks/useHydratedDiscoveryContext";
import { useInsuranceDiscoveryStore } from "@/features/insurance-discovery/store/useInsuranceDiscoveryStore";
import { MOCK_CALCULATION_RUN, MOCK_VOICE_STATUS } from "@/services/mock-data";
import { generateUnifiedSupervisorReply } from "../services/unifiedSupervisorEngine";
import { useVoiceSessionsStore } from "../store/useVoiceSessionsStore";

export interface VoiceSessionsExperienceProps {
  serviceMode: "mock" | "live";
}

export function VoiceSessionsExperience({
  serviceMode,
}: VoiceSessionsExperienceProps) {
  const { m } = useAppMessages();
  const { consents, context, gatedDiscovery } = useHydratedDiscoveryContext({
    forceAuthenticatedCustomer: true,
  });
  const financialRun = useFinancialIntelligenceStore((s) => s.activeRun);
  const { products, shortlistedProductIds } = useInsuranceDiscoveryStore();
  const toggleConsentPurpose = useCustomerWorkspaceStore((s) => s.toggleConsentPurpose);

  const {
    orbState,
    micPermission,
    handsFree,
    muted,
    sessionHistory,
    lastStatusNote,
    setOrbState,
    setMicPermission,
    setHandsFree,
    setMuted,
    setLastStatusNote,
    appendSessionLog,
  } = useVoiceSessionsStore();

  const [transcriptPreview, setTranscriptPreview] = useState<string | null>(null);
  const [browserTestActive, setBrowserTestActive] = useState(false);
  const captureRef = useRef<SpeechCaptureSession | null>(null);

  const voiceCaps = useMemo(() => detectVoiceCapabilities(), []);
  const voiceCallingConsent = Boolean(
    consents.find((c) => c.purpose === "voice_calling")?.granted,
  );
  const aiConsentGranted = Boolean(
    consents.find((c) => c.purpose === "ai_advisory")?.granted,
  );
  const financialConsentGranted = Boolean(
    consents.find((c) => c.purpose === "financial_analysis")?.granted,
  );

  useEffect(() => {
    return () => {
      captureRef.current?.stop();
      speechSynthesisAdapter.stop();
    };
  }, []);

  const handleToggleMic = () => {
    setLastStatusNote(null);

    if (orbState === "speaking") {
      speechSynthesisAdapter.stop();
      setOrbState("interrupted");
      return;
    }

    if (orbState === "listening") {
      captureRef.current?.stop();
      setOrbState("idle");
      return;
    }

    if (!aiConsentGranted) {
      setLastStatusNote("Enable AI Advisory consent before testing spoken Q&A.");
      return;
    }

    if (serviceMode === "live" || !voiceCaps.speechRecognitionSupported) {
      setOrbState("unavailable");
      setMicPermission("unsupported");
      setLastStatusNote(
        "Browser Web Speech API and production cloud Voice AI are unavailable in this runtime.",
      );
      return;
    }

    setBrowserTestActive(true);
    setOrbState("listening");
    captureRef.current = speechRecognitionAdapter.startCapture({
      lang: "en-IN",
      onTranscript: (text, isFinal) => {
        setMicPermission("granted");
        setTranscriptPreview(text);
        if (isFinal && handsFree && text.trim().length >= 3) {
          void submitVoiceTranscript(text);
        }
      },
      onError: (code, msg) => {
        setLastStatusNote(msg);
        if (code === "not-allowed") {
          setMicPermission("denied");
          setOrbState("unavailable");
          appendSessionLog({
            sessionId: `v-denied-${Date.now()}`,
            startedAt: new Date().toISOString(),
            mode: "browser_web_speech_preview",
            transcript: "[Microphone permission denied by browser]",
            assistantReply: "Switched gracefully to text fallback; no audio captured.",
            status: "permission_denied",
          });
        } else {
          setOrbState("interrupted");
        }
      },
      onEnd: () => {
        if (useVoiceSessionsStore.getState().orbState === "listening") {
          setOrbState("idle");
        }
      },
    });
  };

  const submitVoiceTranscript = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !aiConsentGranted) return;

    setOrbState("processing");
    const reply = generateUnifiedSupervisorReply({
      question: trimmed,
      inputMode: "voice",
      context,
      financialConsentGranted,
      latestFinancialRun: financialConsentGranted ? financialRun ?? MOCK_CALCULATION_RUN : null,
      evaluationRun: gatedDiscovery.run,
      products,
      shortlistedIds: shortlistedProductIds,
    });

    appendSessionLog({
      sessionId: `v-prev-${Date.now()}`,
      startedAt: new Date().toISOString(),
      mode: "browser_web_speech_preview",
      transcript: trimmed,
      assistantReply: reply.content,
      status: "completed_preview",
    });

    setTranscriptPreview(null);

    if (!muted && voiceCaps.speechSynthesisSupported) {
      setOrbState("speaking");
      speechSynthesisAdapter.speak(reply.content, {
        muted,
        onStart: () => setOrbState("speaking"),
        onEnd: () => {
          if (useVoiceSessionsStore.getState().orbState === "speaking") {
            setOrbState("idle");
          }
        },
        onUnavailable: (reason) => {
          setOrbState("idle");
          setLastStatusNote(reason);
        },
      });
    } else {
      setOrbState("idle");
    }
  };

  return (
    <div className="space-y-6 pb-12" data-testid="voice-sessions-experience">
      <DiscoveryHeroBanner
        badgeLabel={m.voice.badge}
        title={m.voice.title}
        description={m.voice.subtitle}
        imageSrc="/branding/customer-workspace/hero-voice-sanctuary.jpg"
        imageAlt="Champagne-gold desk microphone with acoustic waves in a calm burgundy and warm ivory study"
        asideBadge={
          <StatusBadge tone="warning" data-testid="voice-provider-status-badge">
            Telephony Provider Not Connected
          </StatusBadge>
        }
        actions={
          <>
            <Link
              href="/advisors"
              data-testid="voice-human-handoff-btn"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-xs hover:opacity-95"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{m.voice.humanHandoff}</span>
            </Link>
            <Link
              href="/advisor-ai"
              className="inline-flex items-center gap-2 rounded-xl border border-border-interactive bg-card/90 px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-card"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              <span>{m.voice.switchToText}</span>
            </Link>
          </>
        }
      />

      {/* Non-Negotiable Production Voice Compliance & Provider Unavailability Disclosure */}
      <section
        aria-label="Production Voice AI capability boundary"
        data-testid="voice-provider-unavailable-banner"
        className="rounded-3xl border border-[var(--nsr-warning-border)]/50 bg-[var(--nsr-warning-bg)]/45 p-5 text-xs space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 font-semibold text-[var(--nsr-warning-text)]">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{m.voice.providerTitle}</span>
          </p>
          <StatusBadge tone={voiceCallingConsent ? "success" : "neutral"}>
            voice_calling consent: {voiceCallingConsent ? "Active" : "Locked (Unverified Provider)"}
          </StatusBadge>
        </div>
        <p className="text-foreground/90">{MOCK_VOICE_STATUS.statusMessage}</p>
        <p className="text-muted-foreground">
          Inbound/outbound phone calling (`voice_calling`) stays locked in Consent &amp; Privacy
          until cloud STT/TTS, telephony webhooks, and applicable Indian telecom &amp; consent rules
          are verified in Stage 9. Browser speech tests below run strictly inside Local Preview and
          are never live PSTN calls.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Acoustic Orb & Session Controls */}
        <section
          aria-label="Interactive Voice Session Controls"
          className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-medium text-foreground">
              Browser Web Speech Test Console
            </h2>
            <StatusBadge tone="accent">
              Mic: {micPermission} · {browserTestActive ? "Session Open" : "Standby"}
            </StatusBadge>
          </div>

          {!aiConsentGranted ? (
            <div
              data-testid="voice-consent-gate"
              className="rounded-2xl border border-border-interactive bg-surface p-4 space-y-2"
            >
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Lock className="h-4 w-4 text-primary dark:text-accent" aria-hidden="true" />
                <span>AI Advisory Consent Required for Speech Answers</span>
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => toggleConsentPurpose("ai_advisory")}
              >
                Enable AI Advisory Consent
              </Button>
            </div>
          ) : null}

          <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-border-interactive/55 bg-surface/90 p-6">
            <AssistantVoiceOrb
              orbState={orbState}
              personaTitle="Voice AI Sanctuary"
              onPress={handleToggleMic}
            />

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                data-testid="voice-start-session-btn"
                onClick={() => {
                  setBrowserTestActive(true);
                  handleToggleMic();
                }}
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{orbState === "listening" ? "Stop Listening" : "Start Browser Speech"}</span>
              </Button>

              {browserTestActive ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  data-testid="voice-end-session-btn"
                  onClick={() => {
                    captureRef.current?.stop();
                    speechSynthesisAdapter.stop();
                    setBrowserTestActive(false);
                    setOrbState("idle");
                  }}
                >
                  <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>End Test</span>
                </Button>
              ) : null}

              {orbState === "speaking" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="voice-interrupt-btn"
                  onClick={() => {
                    speechSynthesisAdapter.stop();
                    setOrbState("interrupted");
                  }}
                >
                  Interrupt Speech
                </Button>
              ) : null}

              <button
                type="button"
                role="switch"
                aria-checked={handsFree}
                data-testid="voice-handsfree-toggle"
                onClick={() => setHandsFree(!handsFree)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                  handsFree
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border-interactive bg-card text-foreground"
                }`}
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hands-Free {handsFree ? "On" : "Off"}</span>
              </button>

              <button
                type="button"
                aria-label={muted ? "Unmute speech output" : "Mute speech output"}
                data-testid="voice-mute-toggle"
                onClick={() => {
                  if (!muted) speechSynthesisAdapter.stop();
                  setMuted(!muted);
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>

            {serviceMode === "mock" ? (
              <button
                type="button"
                disabled={!aiConsentGranted}
                data-testid="voice-preview-sample-btn"
                onClick={() => {
                  setBrowserTestActive(true);
                  setOrbState("listening");
                  setTranscriptPreview(
                    "Explain my Needs Approach protection gap and pure term eligibility.",
                  );
                  window.setTimeout(() => setOrbState("idle"), 200);
                }}
                className="font-semibold text-primary underline underline-offset-2 disabled:opacity-50 dark:text-accent"
              >
                Simulate Local Preview Voice Transcript
              </button>
            ) : null}
          </div>

          {lastStatusNote ? (
            <p
              role="status"
              data-testid="voice-status-note"
              className="flex items-start gap-2 rounded-xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-3 text-[var(--nsr-warning-text)]"
            >
              <MicOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{lastStatusNote}</span>
            </p>
          ) : null}

          {transcriptPreview !== null ? (
            <div
              data-testid="voice-transcript-preview-box"
              className="rounded-2xl border border-border-interactive bg-surface p-3.5 space-y-2"
            >
              <label htmlFor="voice-transcript-edit" className="block font-semibold text-foreground">
                Editable Transcript Preview
              </label>
              <input
                id="voice-transcript-edit"
                data-testid="voice-transcript-input"
                type="text"
                value={transcriptPreview}
                onChange={(e) => setTranscriptPreview(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-card px-3 text-foreground"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setTranscriptPreview(null)}
                >
                  Discard
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={transcriptPreview.trim().length < 2 || !aiConsentGranted}
                  data-testid="voice-transcript-submit"
                  onClick={() => void submitVoiceTranscript(transcriptPreview)}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Submit Spoken Query</span>
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        {/* Right: Session Transcript Log & Honest Call History */}
        <section
          aria-label="Voice session history"
          className="space-y-4 rounded-3xl border border-border bg-card/95 p-5 shadow-xs lg:col-span-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-medium text-foreground">
              Session History
            </h2>
            <StatusBadge tone="neutral">{sessionHistory.length} Browser Tests</StatusBadge>
          </div>

          <div className="rounded-xl border border-border bg-surface/85 p-3 text-[11px] text-muted-foreground">
            <strong className="text-foreground">Live Telephony History:</strong> No phone/PSTN
            calls exist in Local Preview (`providerConfigured: false`). Only local browser Web
            Speech tests run below during this browser session.
          </div>

          {sessionHistory.length === 0 ? (
            <div
              data-testid="voice-history-empty"
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-interactive bg-surface/65 px-6 py-12 text-center"
            >
              <AlertTriangle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <p className="font-semibold text-foreground">No voice sessions recorded yet</p>
              <p className="max-w-sm text-muted-foreground">
                Use the browser microphone orb or simulate a voice transcript on the left to inspect
                transcript-to-advisory handling.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5" data-testid="voice-session-history-list">
              {sessionHistory.map((item) => (
                <li
                  key={item.sessionId}
                  className="rounded-2xl border border-border bg-surface/90 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={item.status === "permission_denied" ? "error" : "accent"}>
                      {item.status === "permission_denied"
                        ? "Mic Denied"
                        : "Browser Speech Test"}
                    </StatusBadge>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(item.startedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </span>
                  </div>
                  <p className="font-semibold text-foreground">“{item.transcript}”</p>
                  <p className="leading-relaxed text-muted-foreground">{item.assistantReply}</p>
                </li>
              ))}
            </ul>
          )}

          <Link
            href="/advisors"
            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline dark:text-accent"
          >
            <span>Prefer speaking to a human advisor? Schedule an advisor slot</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
