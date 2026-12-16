"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import {
  useMultilingualVoiceSession,
  type VoiceProviderTelemetry,
} from "@/features/ai-assistant/hooks/useMultilingualVoiceSession";
import type { VoiceDetectedLocaleNotice } from "@/features/ai-assistant/model/aiAssistantTypes";
import { resolveVoiceBcp47 } from "@/features/ai-assistant/services/voiceServiceAdapters";

export type VoiceState =
  | "idle"
  | "listening"
  | "processing"
  | "responding"
  | "permission_denied"
  | "provider_unavailable"
  | "error";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function resolveBrowserSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function emptySubscribe() {
  return () => {};
}

function readBrowserSttSnapshot() {
  return Boolean(resolveBrowserSpeechRecognition());
}

function readBrowserTtsSnapshot() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function readServerBooleanSnapshot() {
  return false;
}

export interface OnboardingVoiceReplyPayload {
  reply: string;
  responseLocale?: SupportedLocale;
}

export interface OnboardingVoiceController {
  voiceState: VoiceState;
  activeVoiceLocale: SupportedLocale;
  browserSttAvailable: boolean;
  browserTtsAvailable: boolean;
  ttsEnabled: boolean;
  interimTranscript: string;
  statusMessage: string;
  micLevel: number;
  canReplay: boolean;
  detectedLocaleNotice: VoiceDetectedLocaleNotice | null;
  lastProviderMeta: VoiceProviderTelemetry | null;
  setTtsEnabled: (next: boolean) => void;
  startListening: () => void;
  stopListening: () => void;
  interruptSpeaking: () => void;
  replayLastReply: () => Promise<void>;
  acceptDetectedLocaleSwitch: () => void;
  dismissDetectedLocaleSwitch: () => void;
  markProcessingThenResponding: (
    onReadyReply: () =>
      | string
      | OnboardingVoiceReplyPayload
      | Promise<string | OnboardingVoiceReplyPayload>,
  ) => void;
  simulateVoiceState: (state: VoiceState) => void;
  speakAssistantReply: (text: string, replyLocale?: SupportedLocale) => void;
}

/**
 * Explicit-consent Voice Controller (Stage F4 Section 6 + V3/V4 Multilingual Live Voice):
 * - Never auto-requests microphone permission or records on load.
 * - Uses genuine Sarvam/Gemini STT+TTS via MediaRecorder & WAV audio in live mode.
 * - Preserves Local Preview browser Web Speech in mock mode without silent live fallback.
 * - Retains zero raw audio and never logs customer speech.
 */
export function useOnboardingVoice(options: {
  serviceMode?: "mock" | "live";
  onFinalTranscript: (transcript: string, detectedLocale?: SupportedLocale) => void;
}): OnboardingVoiceController {
  const { serviceMode = "mock", onFinalTranscript } = options;
  const { locale, m } = useAppMessages();
  const browserSttAvailable = useSyncExternalStore(
    emptySubscribe,
    readBrowserSttSnapshot,
    readServerBooleanSnapshot,
  );
  const browserTtsAvailable = useSyncExternalStore(
    emptySubscribe,
    readBrowserTtsSnapshot,
    readServerBooleanSnapshot,
  );
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [ttsEnabled, setTtsEnabledState] = useState(serviceMode === "live");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [statusMessage, setStatusMessage] = useState(
    "Microphone is off. Click Start Speaking when you wish to speak, or select Prefer typing? below.",
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const finalCallbackRef = useRef(onFinalTranscript);

  useEffect(() => {
    finalCallbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const liveVoice = useMultilingualVoiceSession({
    serviceMode,
    locale,
    consentGranted: true,
    autoSpeak: ttsEnabled,
    onTranscriptReady: async ({ transcript, detectedLocale }) => {
      if (serviceMode === "live" && transcript.trim()) {
        setStatusMessage(m.voiceUi.processingSpeech);
        finalCallbackRef.current(transcript.trim(), detectedLocale);
      }
    },
    onVoiceError: (msg, code) => {
      setStatusMessage(msg);
      if (code === "PERMISSION_DENIED") {
        setVoiceState("permission_denied");
      } else if (code === "MIC_UNAVAILABLE" || code === "PROVIDER_UNAVAILABLE") {
        setVoiceState("provider_unavailable");
      } else {
        setVoiceState("error");
      }
    },
  });

  const clearTimers = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors on unmount
        }
        recognitionRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [clearTimers]);

  const speakAssistantReply = useCallback(
    (text: string, replyLocale?: SupportedLocale) => {
      if (!ttsEnabled) return;
      if (serviceMode === "live") {
        void liveVoice.speakReply(text, replyLocale ?? locale);
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = resolveVoiceBcp47(replyLocale ?? locale);
        window.speechSynthesis.speak(utterance);
      } catch {
        // never throw on optional TTS
      }
    },
    [liveVoice, locale, serviceMode, ttsEnabled],
  );

  const markProcessingThenResponding = useCallback(
    (
      onReadyReply: () =>
        | string
        | OnboardingVoiceReplyPayload
        | Promise<string | OnboardingVoiceReplyPayload>,
    ) => {
      clearTimers();
      setVoiceState("processing");
      setStatusMessage("Organizing what you shared into your shared onboarding session…");

      transitionTimerRef.current = window.setTimeout(() => {
        void Promise.resolve(onReadyReply())
          .then((result) => {
            const replyText = typeof result === "string" ? result : result.reply;
            const targetLocale =
              (typeof result === "string" ? undefined : result.responseLocale) ??
              liveVoice.activeVoiceLocale ??
              locale;
            setVoiceState("responding");
            setStatusMessage(
              serviceMode === "live"
                ? m.voiceUi.speakingReply
                : "NaviSuRe responded in your Local Preview session.",
            );
            speakAssistantReply(replyText, targetLocale);

            settleTimerRef.current = window.setTimeout(() => {
              setVoiceState("idle");
              setStatusMessage(
                "Ready whenever you wish to speak again, or use Prefer typing? anytime.",
              );
            }, 900);
          })
          .catch((err) => {
            setVoiceState("error");
            setStatusMessage(
              err instanceof Error ? err.message : "Failed to organize onboarding response.",
            );
          });
      }, serviceMode === "live" ? 20 : 180);
    },
    [clearTimers, liveVoice.activeVoiceLocale, locale, m.voiceUi.speakingReply, serviceMode, speakAssistantReply],
  );

  const stopListening = useCallback(() => {
    clearTimers();
    if (serviceMode === "live") {
      liveVoice.stopListening();
      setVoiceState((prev) => (prev === "listening" ? "processing" : prev));
      setStatusMessage(m.voiceUi.processingSpeech);
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop race
      }
      recognitionRef.current = null;
    }
    setInterimTranscript("");
    setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
    setStatusMessage("Microphone stopped. You remain in full control — click to speak again anytime.");
  }, [clearTimers, liveVoice, m.voiceUi.processingSpeech, serviceMode]);

  const startListening = useCallback(() => {
    clearTimers();
    if (serviceMode === "live") {
      setVoiceState("listening");
      setStatusMessage(m.voiceUi.listeningPrompt);
      void liveVoice.startListening();
      return;
    }
    const RecognitionCtor = resolveBrowserSpeechRecognition();
    if (!RecognitionCtor) {
      setVoiceState("provider_unavailable");
      setStatusMessage(
        "Voice speech-to-text is unavailable in this browser and cloud Voice AI is not yet connected. Select Prefer typing? below to continue seamlessly.",
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore prior instance abort error
      }
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = resolveVoiceBcp47(locale);

      recognition.onresult = (event) => {
        let interim = "";
        let finalized = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item?.[0]?.transcript ?? "";
          if (item?.isFinal) {
            finalized += `${text} `;
          } else {
            interim += text;
          }
        }
        setInterimTranscript(interim.trim());
        const cleanFinal = finalized.trim();
        if (cleanFinal) {
          setInterimTranscript("");
          finalCallbackRef.current(cleanFinal);
        }
      };

      recognition.onerror = (event) => {
        recognitionRef.current = null;
        setInterimTranscript("");
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceState("permission_denied");
          setStatusMessage(
            "Microphone permission was denied. Enable browser microphone access to speak, or select Prefer typing? below.",
          );
          return;
        }
        setVoiceState("error");
        setStatusMessage(
          "Could not capture clear voice input right now. Try speaking again or select Prefer typing?.",
        );
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setInterimTranscript("");
        setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
      };

      recognitionRef.current = recognition;
      setVoiceState("listening");
      setStatusMessage("Listening… Speak naturally and click Stop Microphone when finished.");
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setVoiceState("provider_unavailable");
      setStatusMessage(
        "Unable to initialize browser speech recognition. Select Prefer typing? below to continue.",
      );
    }
  }, [clearTimers, liveVoice, locale, m.voiceUi.listeningPrompt, serviceMode]);

  const setTtsEnabled = useCallback(
    (next: boolean) => {
      setTtsEnabledState(next);
      if (!next) {
        liveVoice.interruptSpeaking();
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore cancel failure
          }
        }
      }
    },
    [liveVoice],
  );

  const simulateVoiceState = useCallback(
    (state: VoiceState) => {
      clearTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      setInterimTranscript("");
      setVoiceState(state);

      if (state === "listening") {
        setStatusMessage(
          "Preview State — Listening wave active (no audio is recorded or transmitted).",
        );
      } else if (state === "processing") {
        setStatusMessage(
          "Preview State — Processing captured turn cleanly into the shared session.",
        );
      } else if (state === "responding") {
        setStatusMessage(
          "Preview State — Assistant response animation active (Local Preview only).",
        );
      } else if (state === "permission_denied") {
        setStatusMessage(
          "Permission Denied — Microphone access blocked by browser policy. Animations paused; typed input remains ready.",
        );
      } else if (state === "provider_unavailable") {
        setStatusMessage(
          "Provider Unavailable — Cloud Voice AI (Stage 9) not connected yet and browser speech unavailable. Use Prefer typing? anytime.",
        );
      } else {
        setStatusMessage(
          "Microphone is off. Click Start Speaking when you wish to speak, or select Prefer typing? below.",
        );
      }
    },
    [clearTimers],
  );

  const effectiveVoiceState: VoiceState =
    serviceMode === "live"
      ? liveVoice.orbState === "listening"
        ? "listening"
        : liveVoice.orbState === "transcribing" ||
            liveVoice.orbState === "processing" ||
            liveVoice.orbState === "generating"
          ? "processing"
          : liveVoice.orbState === "speaking"
            ? "responding"
            : liveVoice.errorCode === "PERMISSION_DENIED"
              ? "permission_denied"
              : liveVoice.orbState === "unavailable" ||
                  liveVoice.errorCode === "PROVIDER_UNAVAILABLE" ||
                  liveVoice.errorCode === "RATE_LIMITED"
                ? "provider_unavailable"
                : liveVoice.errorMessage
                  ? "error"
                  : voiceState
      : voiceState;

  return {
    voiceState: effectiveVoiceState,
    activeVoiceLocale: liveVoice.activeVoiceLocale,
    browserSttAvailable,
    browserTtsAvailable,
    ttsEnabled,
    interimTranscript,
    statusMessage:
      serviceMode === "live" && liveVoice.errorMessage
        ? liveVoice.errorMessage
        : statusMessage,
    micLevel: liveVoice.micLevel,
    canReplay: liveVoice.canReplay,
    detectedLocaleNotice: liveVoice.detectedLocaleNotice,
    lastProviderMeta: liveVoice.lastProviderMeta,
    setTtsEnabled,
    startListening,
    stopListening,
    interruptSpeaking: liveVoice.interruptSpeaking,
    replayLastReply: liveVoice.replayLastReply,
    acceptDetectedLocaleSwitch: liveVoice.acceptDetectedLocaleSwitch,
    dismissDetectedLocaleSwitch: liveVoice.dismissDetectedLocaleSwitch,
    markProcessingThenResponding,
    simulateVoiceState,
    speakAssistantReply,
  };
}
