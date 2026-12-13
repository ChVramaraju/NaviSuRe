"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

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

export interface OnboardingVoiceController {
  voiceState: VoiceState;
  browserSttAvailable: boolean;
  browserTtsAvailable: boolean;
  ttsEnabled: boolean;
  interimTranscript: string;
  statusMessage: string;
  setTtsEnabled: (next: boolean) => void;
  startListening: () => void;
  stopListening: () => void;
  markProcessingThenResponding: (onReadyReply: () => string) => void;
  simulateVoiceState: (state: VoiceState) => void;
  speakAssistantReply: (text: string) => void;
}

/**
 * Explicit-consent Voice Controller (Stage F4 Section 6 + Voice-First Refinement):
 * - Never auto-requests microphone permission or records on load.
 * - Communicates Idle, Listening, Processing, Responding, Permission Denied,
 *   Provider Unavailable, and Error states truthfully.
 * - Retains zero raw audio and never logs customer speech.
 */
export function useOnboardingVoice(options: {
  onFinalTranscript: (transcript: string) => void;
}): OnboardingVoiceController {
  const { onFinalTranscript } = options;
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
  const [ttsEnabled, setTtsEnabledState] = useState(false);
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
    (text: string) => {
      if (!ttsEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-IN";
        window.speechSynthesis.speak(utterance);
      } catch {
        // never throw on optional TTS
      }
    },
    [ttsEnabled],
  );

  const markProcessingThenResponding = useCallback(
    (onReadyReply: () => string) => {
      clearTimers();
      setVoiceState("processing");
      setStatusMessage("Organizing what you shared into your shared onboarding session…");

      transitionTimerRef.current = window.setTimeout(() => {
        const reply = onReadyReply();
        setVoiceState("responding");
        setStatusMessage("NaviSuRe responded in your Local Preview session.");
        speakAssistantReply(reply);

        settleTimerRef.current = window.setTimeout(() => {
          setVoiceState("idle");
          setStatusMessage(
            "Ready whenever you wish to speak again, or use Prefer typing? anytime.",
          );
        }, 900);
      }, 180);
    },
    [clearTimers, speakAssistantReply],
  );

  const stopListening = useCallback(() => {
    clearTimers();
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
  }, [clearTimers]);

  const startListening = useCallback(() => {
    clearTimers();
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
      recognition.lang = "en-IN";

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
  }, [clearTimers]);

  const setTtsEnabled = useCallback((next: boolean) => {
    setTtsEnabledState(next);
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel failure
      }
    }
  }, []);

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

  return {
    voiceState,
    browserSttAvailable,
    browserTtsAvailable,
    ttsEnabled,
    interimTranscript,
    statusMessage,
    setTtsEnabled,
    startListening,
    stopListening,
    markProcessingThenResponding,
    simulateVoiceState,
    speakAssistantReply,
  };
}
