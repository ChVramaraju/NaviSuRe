import type { SupportedLocale } from "@navisure/shared-config";
import type { VoiceCapabilityReport } from "../model/aiAssistantTypes";

export const LOCALE_TO_BCP47: Record<SupportedLocale, string> = {
  en: "en-IN",
  hi: "hi-IN",
  te: "te-IN",
  ta: "ta-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  bn: "bn-IN",
  mr: "mr-IN",
  gu: "gu-IN",
};

export function resolveVoiceBcp47(locale: SupportedLocale): string {
  return LOCALE_TO_BCP47[locale] ?? "en-IN";
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Inspects actual browser speech & audio capabilities without ever pretending
 * production cloud Voice AI (Stage 5/7) is connected.
 */
export function detectVoiceCapabilities(): VoiceCapabilityReport {
  if (typeof window === "undefined") {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
      productionVoiceConnected: false,
      statusMessage: "Production Voice AI awaits backend Stage 5/7 integration.",
    };
  }

  const hasRecognition = Boolean(getSpeechRecognitionConstructor());
  const hasSynthesis =
    "speechSynthesis" in window && typeof window.speechSynthesis?.speak === "function";

  if (!hasRecognition && !hasSynthesis) {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
      productionVoiceConnected: false,
      statusMessage:
        "Browser Web Speech API and production Voice AI are unavailable in this environment — type directly or preview transcription UI cleanly.",
    };
  }

  return {
    speechRecognitionSupported: hasRecognition,
    speechSynthesisSupported: hasSynthesis,
    productionVoiceConnected: false,
    statusMessage:
      "Browser Web Speech API detected for Local Preview (optional mic permission required). Production Whisper/TTS connects in Stage 5.",
  };
}

export interface SpeechCaptureSession {
  stop: () => void;
}

export const speechRecognitionAdapter = {
  isSupported(): boolean {
    return Boolean(getSpeechRecognitionConstructor());
  },

  startCapture(callbacks: {
    lang?: string;
    onTranscript: (text: string, isFinal: boolean) => void;
    onError: (code: "not-allowed" | "no-speech" | "unavailable", message: string) => void;
    onEnd: () => void;
  }): SpeechCaptureSession | null {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError(
        "unavailable",
        "Browser speech recognition is unavailable here. Use typed input or Local Preview sample voice capture.",
      );
      return null;
    }

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = callbacks.lang ?? "en-IN";

      recognition.onresult = (event) => {
        let combined = "";
        let final = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          if (item?.[0]?.transcript) {
            combined += item[0].transcript;
            if (item.isFinal) final = true;
          }
        }
        callbacks.onTranscript(combined.trim(), final);
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          callbacks.onError(
            "not-allowed",
            "Microphone permission was denied. Allow mic access in browser settings or continue typing below.",
          );
          return;
        }
        callbacks.onError(
          "no-speech",
          "Could not capture clear speech. Retry microphone capture or edit text below.",
        );
      };

      recognition.onend = () => {
        callbacks.onEnd();
      };

      recognition.start();
      return {
        stop: () => {
          try {
            recognition.stop();
          } catch {
            // Safe cleanup if already ended
          }
        },
      };
    } catch {
      callbacks.onError(
        "unavailable",
        "Unable to initialize browser speech capture. Use text input cleanly instead.",
      );
      return null;
    }
  },
};

export const speechSynthesisAdapter = {
  isSupported(): boolean {
    if (typeof window === "undefined") return false;
    return "speechSynthesis" in window && typeof window.speechSynthesis?.speak === "function";
  },

  speak(
    text: string,
    callbacks: {
      muted: boolean;
      lang?: string;
      onStart: () => void;
      onEnd: () => void;
      onUnavailable: (reason: string) => void;
    },
  ): void {
    if (callbacks.muted) {
      callbacks.onEnd();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      callbacks.onUnavailable("Audio speech synthesis is unavailable in this browser/environment.");
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 600));
      utterance.lang = callbacks.lang ?? "en-IN";
      utterance.rate = 1.0;
      utterance.onstart = callbacks.onStart;
      utterance.onend = callbacks.onEnd;
      utterance.onerror = () => callbacks.onEnd();
      window.speechSynthesis.speak(utterance);
    } catch {
      callbacks.onUnavailable("Speech playback could not start cleanly.");
    }
  },

  stop(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore stop errors in partial environments
      }
    }
  },
};

export function startBrowserSpeechRecognition(
  locale: SupportedLocale,
  callbacks: {
    onTranscript: (transcript: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  },
): () => void {
  if (!speechRecognitionAdapter.isSupported()) {
    callbacks.onError(
      "Web Speech API speech recognition is unavailable in this browser environment. Continue by typing or use live mode.",
    );
    return () => undefined;
  }
  let latestTranscript = "";
  const session = speechRecognitionAdapter.startCapture({
    lang: resolveVoiceBcp47(locale),
    onTranscript: (text, isFinal) => {
      latestTranscript = text;
      if (isFinal && text.trim()) {
        callbacks.onTranscript(text.trim());
      }
    },
    onError: (_code, msg) => callbacks.onError(msg),
    onEnd: () => {
      if (latestTranscript.trim()) {
        callbacks.onTranscript(latestTranscript.trim());
      }
      callbacks.onEnd();
    },
  });
  return () => {
    session?.stop();
  };
}

export function speakWithBrowserVoice(
  text: string,
  locale: SupportedLocale,
  callbacks: {
    onEnd: () => void;
    onError: (reason: string) => void;
  },
): () => void {
  speechSynthesisAdapter.speak(text, {
    muted: false,
    lang: resolveVoiceBcp47(locale),
    onStart: () => undefined,
    onEnd: callbacks.onEnd,
    onUnavailable: callbacks.onError,
  });
  return () => {
    speechSynthesisAdapter.stop();
  };
}
