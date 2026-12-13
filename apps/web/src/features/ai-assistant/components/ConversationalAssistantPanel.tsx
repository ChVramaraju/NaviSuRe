"use client";

import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Quote,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useIsHydrated } from "@/i18n/useAppMessages";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type {
  AssistantActionChip,
  AssistantConversationMessage,
  AssistantPersonaId,
  MicrophonePermissionState,
  VoiceOrbState,
} from "../model/aiAssistantTypes";
import {
  detectVoiceCapabilities,
  speechRecognitionAdapter,
  speechSynthesisAdapter,
  type SpeechCaptureSession,
} from "../services/voiceServiceAdapters";
import { useAiAssistantStore } from "../store/useAiAssistantStore";
import { AssistantVoiceOrb } from "./AssistantVoiceOrb";

export interface ConversationalAssistantPanelProps {
  persona: AssistantPersonaId;
  title: string;
  subtitle: string;
  welcomeSummary: string;
  suggestedQuestions: string[];
  consentAllowed: boolean;
  consentBlockedReason: string;
  serviceMode: "mock" | "live";
  onSubmitTurn: (
    question: string,
    inputMode: "text" | "voice",
  ) => Promise<AssistantConversationMessage | null>;
  onExecuteAction: (action: AssistantActionChip) => void;
  contextBadgeLabel?: string;
  sampleVoicePhrase?: string;
  testIdPrefix?: string;
}

/**
 * Shared AI & Voice assistant panel supporting both Desktop persistent expandable panel
 * and Mobile accessible full-screen/bottom-sheet drawer, while strictly isolating
 * `navisure_ai` and `policylens_ai` threads, prompts, and consent rules.
 */
export function ConversationalAssistantPanel({
  persona,
  title,
  subtitle,
  welcomeSummary,
  suggestedQuestions,
  consentAllowed,
  consentBlockedReason,
  serviceMode,
  onSubmitTurn,
  onExecuteAction,
  contextBadgeLabel,
  sampleVoicePhrase = "Which plans may suit my family?",
  testIdPrefix = persona,
}: ConversationalAssistantPanelProps) {
  const thread = useAiAssistantStore((s) => s[persona]);
  const setPanelOpen = useAiAssistantStore((s) => s.setPanelOpen);
  const setMobileSheetOpen = useAiAssistantStore((s) => s.setMobileSheetOpen);
  const appendUserAndAssistantMessages = useAiAssistantStore(
    (s) => s.appendUserAndAssistantMessages,
  );
  const clearConversation = useAiAssistantStore((s) => s.clearConversation);
  const pendingNavisurePrompt = useAiAssistantStore((s) => s.pendingNavisurePrompt);
  const setPendingNavisurePrompt = useAiAssistantStore((s) => s.setPendingNavisurePrompt);

  const [textInput, setTextInput] = useState("");
  const [busy, setBusy] = useState(false);

  // Voice & Audio state
  const [orbState, setOrbState] = useState<VoiceOrbState>("idle");
  const [micPermission, setMicPermission] = useState<MicrophonePermissionState>("prompt");
  const [transcriptPreview, setTranscriptPreview] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);

  const hydrated = useIsHydrated();
  const captureSessionRef = useRef<SpeechCaptureSession | null>(null);
  const voiceCapabilities = useMemo(
    () =>
      hydrated
        ? detectVoiceCapabilities()
        : {
            speechRecognitionSupported: false,
            speechSynthesisSupported: false,
            productionVoiceConnected: false,
            statusMessage: "Production Voice AI awaits backend Stage 5/7 integration.",
          },
    [hydrated],
  );

  const hasActivePendingPrompt =
    persona === "navisure_ai" && Boolean(pendingNavisurePrompt) && consentAllowed;
  const effectiveTextInput =
    textInput.length > 0
      ? textInput
      : hasActivePendingPrompt && pendingNavisurePrompt
        ? pendingNavisurePrompt
        : "";
  const effectivePanelOpen = thread.panelOpen || hasActivePendingPrompt;

  useEffect(() => {
    return () => {
      captureSessionRef.current?.stop();
      speechSynthesisAdapter.stop();
    };
  }, []);

  const speakResponseText = (content: string) => {
    if (audioMuted || !voiceCapabilities.speechSynthesisSupported) {
      return;
    }
    setOrbState("speaking");
    speechSynthesisAdapter.speak(content, {
      muted: audioMuted,
      onStart: () => setOrbState("speaking"),
      onEnd: () => setOrbState((curr) => (curr === "speaking" ? "idle" : curr)),
      onUnavailable: (reason) => {
        setOrbState("idle");
        setVoiceError(reason);
      },
    });
  };

  const dispatchQuestion = async (rawQuestion: string, inputMode: "text" | "voice") => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || !consentAllowed || busy) return;

    setBusy(true);
    setVoiceError(null);
    setOrbState("processing");

    const userMsg: AssistantConversationMessage = {
      messageId: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
      inputMode,
      dataOrigin: serviceMode === "mock" ? "simulated_local_preview" : "live_verified_llm",
    };

    const reply = await onSubmitTurn(trimmed, inputMode);
    setBusy(false);

    if (reply) {
      appendUserAndAssistantMessages(persona, userMsg, reply);
      if (inputMode === "text") {
        setTextInput("");
        if (persona === "navisure_ai" && pendingNavisurePrompt) {
          setPendingNavisurePrompt(null);
        }
      } else {
        setTranscriptPreview(null);
      }

      if (inputMode === "voice" && !audioMuted) {
        speakResponseText(reply.content);
      } else {
        setOrbState("idle");
      }
      return;
    }

    setOrbState("idle");
  };

  const handleToggleVoiceCapture = () => {
    setVoiceError(null);

    if (orbState === "speaking") {
      speechSynthesisAdapter.stop();
      setOrbState("interrupted");
      return;
    }

    if (orbState === "listening") {
      captureSessionRef.current?.stop();
      captureSessionRef.current = null;
      setOrbState("idle");
      return;
    }

    if (!consentAllowed) {
      setVoiceError(consentBlockedReason);
      return;
    }

    if (serviceMode === "live") {
      setOrbState("unavailable");
      setMicPermission("unsupported");
      setVoiceError(
        "Production cloud Voice AI awaits Stage 5 integration. Live mode refuses simulated speech.",
      );
      return;
    }

    if (!speechRecognitionAdapter.isSupported()) {
      setOrbState("unavailable");
      setMicPermission("unsupported");
      setVoiceError(voiceCapabilities.statusMessage);
      return;
    }

    setOrbState("listening");
    const session = speechRecognitionAdapter.startCapture({
      lang: "en-IN",
      onTranscript: (text, isFinal) => {
        setMicPermission("granted");
        setTranscriptPreview(text);
        if (isFinal && handsFreeMode && text.trim().length >= 3) {
          void dispatchQuestion(text, "voice");
        }
      },
      onError: (code, message) => {
        setVoiceError(message);
        if (code === "not-allowed") {
          setMicPermission("denied");
          setOrbState("unavailable");
        } else {
          setOrbState("interrupted");
        }
      },
      onEnd: () => {
        setOrbState((prev) => (prev === "listening" ? "idle" : prev));
      },
    });
    captureSessionRef.current = session;
  };

  const handleSimulateLocalVoiceSample = () => {
    if (!consentAllowed || serviceMode !== "mock") return;
    setVoiceError(null);
    setOrbState("listening");
    setTranscriptPreview(sampleVoicePhrase);
    window.setTimeout(() => {
      setOrbState("idle");
    }, 280);
  };

  const renderBodyContent = (isMobileOverlay: boolean) => (
    <div
      className="flex flex-col gap-3.5"
      data-testid={`${testIdPrefix}-assistant-body`}
    >
      {/* Voice Orb & Controls Deck */}
      <div className="rounded-2xl border border-border-interactive/60 bg-surface/90 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AssistantVoiceOrb
            orbState={orbState}
            personaTitle={title}
            onPress={handleToggleVoiceCapture}
            compact
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={handsFreeMode}
              data-testid={`${testIdPrefix}-handsfree-toggle`}
              disabled={!consentAllowed}
              onClick={() => setHandsFreeMode((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                handsFreeMode
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border-interactive bg-card text-foreground hover:bg-elevated"
              }`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>Hands-Free {handsFreeMode ? "On" : "Off"}</span>
            </button>

            <button
              type="button"
              aria-label={audioMuted ? "Unmute spoken responses" : "Mute spoken responses"}
              data-testid={`${testIdPrefix}-mute-toggle`}
              onClick={() => {
                if (!audioMuted) speechSynthesisAdapter.stop();
                setAudioMuted((prev) => !prev);
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground hover:bg-elevated"
            >
              {audioMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-primary dark:text-accent" aria-hidden="true" />
              )}
            </button>

            {orbState === "speaking" ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                data-testid={`${testIdPrefix}-interrupt-btn`}
                onClick={() => {
                  speechSynthesisAdapter.stop();
                  setOrbState("interrupted");
                }}
              >
                Stop Speaking
              </Button>
            ) : null}
          </div>
        </div>

        {/* Visible Active Mic Indicator when listening */}
        {orbState === "listening" ? (
          <div
            role="status"
            data-testid={`${testIdPrefix}-mic-active-indicator`}
            className="flex items-center justify-between gap-2 rounded-xl border border-[#D8B991]/55 bg-[#713B4A]/12 px-3 py-1.5 text-[11px] font-semibold text-primary dark:text-accent"
          >
            <span className="inline-flex items-center gap-1.5">
              <Mic className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
              <span>Microphone Active ({handsFreeMode ? "Hands-Free Mode" : "Push-to-Talk"})</span>
            </span>
            <button
              type="button"
              onClick={handleToggleVoiceCapture}
              className="underline underline-offset-2"
            >
              Stop
            </button>
          </div>
        ) : null}

        {/* Explicit Voice Boundary & Preview Transcript Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            {micPermission === "denied"
              ? "Microphone denied — text mode remains active."
              : voiceCapabilities.speechRecognitionSupported
                ? "Browser speech adapter active (Stage 5 Whisper/TTS pending)."
                : "Cloud Voice AI unconfigured — speak via browser when supported or preview transcript."}
          </span>
          {serviceMode === "mock" ? (
            <button
              type="button"
              disabled={!consentAllowed}
              data-testid={`${testIdPrefix}-voice-sample-btn`}
              onClick={handleSimulateLocalVoiceSample}
              className="font-semibold text-primary underline underline-offset-2 disabled:opacity-50 dark:text-accent"
            >
              Preview Voice Transcript
            </button>
          ) : null}
        </div>

        {voiceError ? (
          <p
            role="status"
            data-testid={`${testIdPrefix}-voice-error`}
            className="flex items-start gap-1.5 rounded-lg border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-2 text-[11px] text-[var(--nsr-warning-text)]"
          >
            <MicOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{voiceError}</span>
          </p>
        ) : null}

        {/* Editable Voice Transcript Confirmation Bar */}
        {transcriptPreview !== null ? (
          <div
            data-testid={`${testIdPrefix}-transcript-preview`}
            className="rounded-xl border border-border-interactive bg-card p-2.5 text-xs space-y-2"
          >
            <label
              htmlFor={`${testIdPrefix}-transcript-edit-${isMobileOverlay ? "m" : "d"}`}
              className="block text-[10.5px] font-semibold text-foreground uppercase"
            >
              Transcript Preview (Confirm or Edit Before Submitting)
            </label>
            <input
              id={`${testIdPrefix}-transcript-edit-${isMobileOverlay ? "m" : "d"}`}
              data-testid={`${testIdPrefix}-transcript-input`}
              type="text"
              value={transcriptPreview}
              onChange={(e) => setTranscriptPreview(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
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
                disabled={busy || transcriptPreview.trim().length < 2}
                data-testid={`${testIdPrefix}-submit-voice-btn`}
                onClick={() => void dispatchQuestion(transcriptPreview, "voice")}
              >
                Submit Voice Query
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Consent Gate Notice inside Assistant */}
      {!consentAllowed ? (
        <div
          data-testid={`${testIdPrefix}-consent-blocked`}
          className="rounded-2xl border border-[var(--nsr-warning-border)]/45 bg-[var(--nsr-warning-bg)]/45 p-4 text-xs space-y-2"
        >
          <p className="flex items-center gap-1.5 font-semibold text-[var(--nsr-warning-text)]">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Conversational AI &amp; Voice Paused Pending Consent</span>
          </p>
          <p className="text-foreground/90">{consentBlockedReason}</p>
          <Link
            href="/settings/privacy"
            className="inline-flex font-semibold text-primary underline underline-offset-2 dark:text-accent"
          >
            Review Granular D2 Consents →
          </Link>
        </div>
      ) : (
        <>
          {/* Context-aware Suggested Questions */}
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-semibold tracking-wide text-muted-foreground uppercase">
              Suggested Prompts
            </p>
            <div className="flex flex-wrap gap-1.5">
              {suggestedQuestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() => void dispatchQuestion(prompt, "text")}
                  className="rounded-full border border-border-interactive/80 bg-surface px-2.5 py-1 text-left text-[11px] font-medium text-foreground transition-colors hover:bg-elevated disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-turn Conversation Transcript */}
          <div
            data-testid={`${testIdPrefix}-messages-feed`}
            className="max-h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-border bg-surface/75 p-3.5"
          >
            {thread.messages.length === 0 ? (
              <div className="space-y-1.5 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">{welcomeSummary}</p>
                <p>
                  Responses run in{" "}
                  {serviceMode === "mock"
                    ? "Simulated Local Preview (session-only; zero permanent storage)"
                    : "Verified Live Mode"}
                  . Tap any suggested question above or speak using the voice orb.
                </p>
              </div>
            ) : (
              thread.messages.map((msg) => (
                <article
                  key={msg.messageId}
                  data-testid={`${testIdPrefix}-msg-${msg.role}`}
                  className={`rounded-xl border p-3 text-xs space-y-2 ${
                    msg.role === "user"
                      ? "ml-6 border-primary/35 bg-primary/8 text-foreground dark:border-accent/35 dark:bg-accent/10"
                      : "mr-3 border-border bg-card text-foreground"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {msg.role === "user"
                        ? msg.inputMode === "voice"
                          ? "You (Voice Query)"
                          : "You"
                        : title}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.role === "assistant" ? (
                        <>
                          <StatusBadge tone="neutral">
                            {msg.dataOrigin === "simulated_local_preview"
                              ? "Simulated Local Preview"
                              : "Live AI"}
                          </StatusBadge>
                          {voiceCapabilities.speechSynthesisSupported ? (
                            <button
                              type="button"
                              aria-label="Listen to response"
                              onClick={() => speakResponseText(msg.content)}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground hover:text-foreground"
                            >
                              <Volume2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>

                  <p className="leading-relaxed text-foreground/95">{msg.content}</p>

                  {/* PolicyLens 4-Layer Evidence Breakdown inside Assistant Reply */}
                  {msg.evidence ? (
                    <div className="space-y-2 border-t border-border/60 pt-2">
                      {msg.evidence.verdictLabel ? (
                        <StatusBadge
                          tone={
                            msg.evidence.verdictLabel === "Supported"
                              ? "success"
                              : msg.evidence.verdictLabel === "Contradicted"
                                ? "error"
                                : "warning"
                          }
                        >
                          {msg.evidence.verdictLabel}
                        </StatusBadge>
                      ) : null}

                      {msg.evidence.verbatimQuotes.length > 0 ? (
                        <div className="rounded-lg border-l-2 border-emerald-700 bg-[var(--nsr-success-bg)]/30 p-2 text-[11px] space-y-1 dark:border-emerald-400">
                          <p className="flex items-center gap-1 font-bold text-[var(--nsr-success-text)]">
                            <Quote className="h-3 w-3" aria-hidden="true" />
                            <span>Layer 1 · Verbatim Evidence</span>
                          </p>
                          {msg.evidence.verbatimQuotes.slice(0, 2).map((qItem, idx) => (
                            <p key={idx} className="font-serif text-foreground">
                              “{qItem.quote}”{" "}
                              <span className="font-sans text-muted-foreground">
                                ({qItem.sectionRef ?? qItem.sectionName}, Page {qItem.pageNumber ?? "?"})
                              </span>
                            </p>
                          ))}
                        </div>
                      ) : null}

                      {msg.evidence.observationsOrConflicts.length > 0 ? (
                        <p className="flex items-start gap-1 text-[11px] text-[var(--nsr-warning-text)]">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            <strong>Conflict:</strong> {msg.evidence.observationsOrConflicts[0]}
                          </span>
                        </p>
                      ) : null}

                      {msg.evidence.missingOrUnsupported.length > 0 ? (
                        <p className="flex items-start gap-1 text-[11px] text-[var(--nsr-error-text)]">
                          <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            <strong>Missing / Unknown:</strong> {msg.evidence.missingOrUnsupported[0]}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Contextual Executable Actions */}
                  {msg.actions && msg.actions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.actions.map((act) => (
                        <button
                          key={act.actionId}
                          type="button"
                          data-testid={`assistant-action-${act.type}`}
                          onClick={() => onExecuteAction(act)}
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

            {busy ? (
              <p
                role="status"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"
              >
                <Sparkles className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                <span>Thinking cleanly across your context…</span>
              </p>
            ) : null}
          </div>

          {thread.lastError ? (
            <p className="flex items-center gap-1.5 text-xs text-[var(--nsr-error-text)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{thread.lastError}</span>
            </p>
          ) : null}

          {/* Text Input & Clear Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void dispatchQuestion(effectiveTextInput, "text");
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <label
              htmlFor={`${testIdPrefix}-chat-input-${isMobileOverlay ? "m" : "d"}`}
              className="sr-only"
            >
              Ask {title}
            </label>
            <input
              id={`${testIdPrefix}-chat-input-${isMobileOverlay ? "m" : "d"}`}
              data-testid={`${testIdPrefix}-chat-input`}
              type="text"
              value={effectiveTextInput}
              onChange={(e) => {
                if (persona === "navisure_ai" && pendingNavisurePrompt) {
                  setPendingNavisurePrompt(null);
                }
                setTextInput(e.target.value);
              }}
              placeholder={
                title.toLowerCase().startsWith("ask ")
                  ? `${title} by typing or use the mic orb…`
                  : `Ask ${title} by typing or use the mic orb…`
              }
              className="h-10 min-w-[180px] flex-1 rounded-xl border border-border-interactive bg-surface px-3 text-xs text-foreground placeholder:text-muted-foreground"
            />
            <Button
              type="submit"
              size="sm"
              disabled={busy || effectiveTextInput.trim().length < 2}
              data-testid={`${testIdPrefix}-chat-submit`}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send</span>
            </Button>
            {thread.messages.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label="Clear conversation"
                data-testid={`${testIdPrefix}-clear-chat`}
                onClick={() => clearConversation(persona)}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </form>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop & Tablet Expandable Conversational Workspace */}
      <section
        aria-label={title}
        data-testid={`${testIdPrefix}-desktop-panel`}
        className="hidden rounded-3xl border border-[#713B4A]/35 bg-card/96 p-5 shadow-sm dark:border-[#D8B991]/35 md:block"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-medium text-foreground">{title}</h2>
              <StatusBadge tone="accent">Text + Voice Assistant</StatusBadge>
              {contextBadgeLabel ? (
                <StatusBadge tone="neutral">{contextBadgeLabel}</StatusBadge>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>

          <button
            type="button"
            aria-expanded={effectivePanelOpen}
            data-testid={`${testIdPrefix}-desktop-toggle`}
            onClick={() => {
              if (persona === "navisure_ai" && pendingNavisurePrompt) {
                setPendingNavisurePrompt(null);
              }
              setPanelOpen(persona, !effectivePanelOpen);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-interactive bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-elevated"
          >
            <span>{effectivePanelOpen ? "Collapse Guide" : `Open ${title}`}</span>
            {effectivePanelOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {effectivePanelOpen ? <div className="mt-4">{renderBodyContent(false)}</div> : null}
      </section>

      {/* Mobile Assistant Trigger Bar & Accessible Dedicated Bottom Sheet */}
      <div className="md:hidden">
        <button
          type="button"
          data-testid={`${testIdPrefix}-mobile-open-btn`}
          onClick={() => setMobileSheetOpen(persona, true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#713B4A]/40 bg-gradient-to-r from-[#4D1D2C] to-[#713B4A] px-4 py-3 text-left text-[#FFFDFB] shadow-md dark:border-[#D8B991]/40 dark:from-[#2A151C] dark:to-[#3A1E28]"
        >
          <span className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4 text-[#D8B991]" aria-hidden="true" />
            <span>
              <strong className="block text-xs">{title}</strong>
              <span className="text-[11px] text-[#E9DCD5]">
                Tap for Text &amp; Voice Assistant ({thread.messages.length} msgs)
              </span>
            </span>
          </span>
          <Mic className="h-4 w-4 text-[#D8B991]" aria-hidden="true" />
        </button>

        {thread.mobileSheetOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${title} mobile conversation`}
            data-testid={`${testIdPrefix}-mobile-sheet`}
            className="fixed inset-0 z-50 flex flex-col justify-end"
          >
            <div
              className="fixed inset-0 bg-[#171213]/65 backdrop-blur-xs"
              onClick={() => setMobileSheetOpen(persona, false)}
              aria-hidden="true"
            />
            <div className="relative z-10 max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-border-interactive bg-background p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                <div>
                  <h2 className="font-display text-lg font-medium text-foreground">{title}</h2>
                  <p className="text-[11px] text-muted-foreground">{subtitle}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close mobile assistant"
                  data-testid={`${testIdPrefix}-mobile-close-btn`}
                  onClick={() => setMobileSheetOpen(persona, false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-interactive bg-card text-foreground"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {renderBodyContent(true)}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
