"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupportedLocale } from "@navisure/shared-config";
import { useAppMessages } from "@/i18n/useAppMessages";
import { useUiStore } from "@/stores/ui-store";
import type {
  VoiceClientErrorCode,
  VoiceDetectedLocaleNotice,
} from "../model/aiAssistantTypes";
import {
  normalizeVoiceError,
  splitSpeechTextChunks,
  syncCustomerLocalePreference,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from "../services/voiceApiClient";
import {
  speakWithBrowserVoice,
  startBrowserSpeechRecognition,
} from "../services/voiceServiceAdapters";
import type { VoiceOrbState } from "../model/aiAssistantTypes";

export interface UseMultilingualVoiceSessionOptions {
  serviceMode: "mock" | "live";
  locale: SupportedLocale;
  consentGranted?: boolean;
  autoSpeak?: boolean;
  handsFree?: boolean;
  autoSwitchLocale?: boolean;
  onLocaleChange?: (nextLocale: SupportedLocale) => void;
  onTranscriptReady?: (result: {
    transcript: string;
    detectedLocale: SupportedLocale;
    languageSwitched: boolean;
    inputMode: "voice";
    confidence: number | null;
    providerUsed: string;
  }) => void | Promise<void>;
  onVoiceError?: (message: string, code: VoiceClientErrorCode) => void;
}

export interface VoiceProviderTelemetry {
  sttProvider?: string;
  ttsProvider?: string;
  fallbackUsed: boolean;
  latencyMs?: number;
  confidence?: number | null;
}

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/wav",
] as const;

function pickSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export function useMultilingualVoiceSession(
  options: UseMultilingualVoiceSessionOptions,
) {
  const {
    serviceMode,
    locale,
    consentGranted = true,
    autoSpeak: autoSpeakOverride,
    handsFree: handsFreeOverride,
    autoSwitchLocale = false,
    onLocaleChange,
    onTranscriptReady,
    onVoiceError,
  } = options;

  const { m } = useAppMessages();
  const voiceUi = m.voiceUi;

  const storeAutoSpeak = useUiStore((s) => s.voiceAutoSpeak);
  const storeHandsFree = useUiStore((s) => s.voiceHandsFree);
  const setStoreLocale = useUiStore((s) => s.setLocale);

  const effectiveAutoSpeak = autoSpeakOverride ?? storeAutoSpeak;
  const effectiveHandsFree = handsFreeOverride ?? storeHandsFree;

  const [orbState, setOrbState] = useState<VoiceOrbState>("idle");
  const [spokenLocaleOverride, setSpokenLocaleOverride] = useState<{
    baseLocale: SupportedLocale;
    locale: SupportedLocale;
  } | null>(null);
  const activeVoiceLocale =
    spokenLocaleOverride && spokenLocaleOverride.baseLocale === locale
      ? spokenLocaleOverride.locale
      : locale;
  const setActiveVoiceLocale = useCallback(
    (nextLocale: SupportedLocale) => {
      setSpokenLocaleOverride({ baseLocale: locale, locale: nextLocale });
    },
    [locale],
  );
  const [micLevel, setMicLevel] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<VoiceClientErrorCode | null>(null);
  const [detectedLocaleNotice, setDetectedLocaleNotice] =
    useState<VoiceDetectedLocaleNotice | null>(null);
  const [lastProviderMeta, setLastProviderMeta] = useState<VoiceProviderTelemetry | null>(null);
  const [canReplay, setCanReplay] = useState<boolean>(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserTimerRef = useRef<number | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const speechStopHandleRef = useRef<(() => void) | null>(null);
  const mockSttStopRef = useRef<(() => void) | null>(null);

  const requestAbortRef = useRef<AbortController | null>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentAudioUrlRef = useRef<string | null>(null);
  const playbackEpochRef = useRef<number>(0);

  const lastSpokenTextRef = useRef<string>("");
  const lastSpokenLocaleRef = useRef<SupportedLocale>(locale);
  const cachedAudioBlobsRef = useRef<{
    key: string;
    blobs: Blob[];
    provider: string;
    fallbackUsed: boolean;
    latencyMs: number;
  } | null>(null);

  const localizeClientError = useCallback(
    (code: VoiceClientErrorCode, fallbackText: string): string => {
      switch (code) {
        case "PERMISSION_DENIED":
          return voiceUi.permissionDenied;
        case "MIC_UNAVAILABLE":
          return voiceUi.micUnavailable;
        case "CONSENT_REQUIRED":
          return voiceUi.consentRequired;
        case "RATE_LIMITED":
          return voiceUi.rateLimited;
        case "PROVIDER_UNAVAILABLE":
          return voiceUi.providerUnavailable;
        default:
          return fallbackText;
      }
    },
    [voiceUi],
  );

  const emitError = useCallback(
    (code: VoiceClientErrorCode, rawMessage: string, nextOrb: VoiceOrbState = "idle") => {
      const msg = localizeClientError(code, rawMessage);
      setErrorCode(code);
      setErrorMessage(msg);
      setOrbState(nextOrb);
      onVoiceError?.(msg, code);
    },
    [localizeClientError, onVoiceError],
  );

  const clearAudioMonitor = useCallback(() => {
    if (analyserTimerRef.current !== null) {
      window.clearInterval(analyserTimerRef.current);
      analyserTimerRef.current = null;
    }
    setMicLevel(0);
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const stopActivePlayback = useCallback((markInterrupted: boolean) => {
    playbackEpochRef.current += 1;
    if (requestAbortRef.current) {
      requestAbortRef.current.abort();
      requestAbortRef.current = null;
    }
    if (speechStopHandleRef.current) {
      speechStopHandleRef.current();
      speechStopHandleRef.current = null;
    }
    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause();
        currentAudioRef.current.removeAttribute("src");
        currentAudioRef.current.load();
      } catch {
        // Ignore cleanup errors
      }
      currentAudioRef.current = null;
    }
    if (currentAudioUrlRef.current) {
      try {
        URL.revokeObjectURL(currentAudioUrlRef.current);
      } catch {
        // Ignore revoke errors
      }
      currentAudioUrlRef.current = null;
    }
    if (markInterrupted) {
      setOrbState("interrupted");
    }
  }, []);

  const interruptSpeaking = useCallback(() => {
    stopActivePlayback(true);
  }, [stopActivePlayback]);

  const stopListening = useCallback(() => {
    if (mockSttStopRef.current) {
      mockSttStopRef.current();
      mockSttStopRef.current = null;
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }, []);

  useEffect(() => {
    return () => {
      stopActivePlayback(false);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      if (mockSttStopRef.current) {
        mockSttStopRef.current();
      }
      clearAudioMonitor();
    };
  }, [clearAudioMonitor, stopActivePlayback]);

  const playAudioBlob = useCallback(
    (blob: Blob, epoch: number): Promise<void> =>
      new Promise((resolve, reject) => {
        if (playbackEpochRef.current !== epoch) {
          resolve();
          return;
        }
        const url = URL.createObjectURL(blob);
        currentAudioUrlRef.current = url;
        const audio = new Audio(url);
        currentAudioRef.current = audio;

        const finish = (err?: unknown) => {
          if (currentAudioRef.current === audio) {
            currentAudioRef.current = null;
          }
          if (currentAudioUrlRef.current === url) {
            try {
              URL.revokeObjectURL(url);
            } catch {
              // Ignore
            }
            currentAudioUrlRef.current = null;
          }
          if (err) reject(err);
          else resolve();
        };

        audio.onended = () => finish();
        audio.onerror = () =>
          finish(new Error("Audio playback failed in browser HTMLAudioElement."));

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise.catch((err) => {
            if (playbackEpochRef.current !== epoch) {
              finish();
            } else {
              finish(err);
            }
          });
        }
      }),
    [],
  );

  const speakReply = useCallback(
    async (text: string, speakLocale?: SupportedLocale) => {
      const targetLocale = speakLocale ?? activeVoiceLocale ?? locale;
      if (speakLocale && speakLocale !== activeVoiceLocale) {
        setActiveVoiceLocale(speakLocale);
      }
      const trimmed = text.trim();
      if (!trimmed) return;

      lastSpokenTextRef.current = trimmed;
      lastSpokenLocaleRef.current = targetLocale;
      setCanReplay(true);

      stopActivePlayback(false);
      const epoch = playbackEpochRef.current;

      if (serviceMode === "mock") {
        setOrbState("speaking");
        const stopFn = speakWithBrowserVoice(trimmed, targetLocale, {
          onEnd: () => {
            if (playbackEpochRef.current === epoch) {
              setOrbState("idle");
            }
          },
          onError: (msg) => {
            if (playbackEpochRef.current === epoch) {
              setOrbState("idle");
              setErrorMessage(msg);
            }
          },
        });
        speechStopHandleRef.current = stopFn;
        return;
      }

      if (!consentGranted) {
        emitError("CONSENT_REQUIRED", voiceUi.consentRequired, "idle");
        return;
      }

      const chunks = splitSpeechTextChunks(trimmed, 420);
      if (chunks.length === 0) return;

      const cacheKey = `${targetLocale}::${trimmed}`;
      setErrorMessage(null);
      setErrorCode(null);
      setOrbState("speaking");

      const controller = new AbortController();
      requestAbortRef.current = controller;

      try {
        if (cachedAudioBlobsRef.current?.key === cacheKey) {
          for (const cachedBlob of cachedAudioBlobsRef.current.blobs) {
            if (playbackEpochRef.current !== epoch) return;
            await playAudioBlob(cachedBlob, epoch);
          }
          if (playbackEpochRef.current === epoch) {
            setOrbState("idle");
          }
          return;
        }

        const fetchedBlobs: Blob[] = [];
        let lastProvider = "sarvam";
        let anyFallback = false;
        let totalLatency = 0;

        for (let i = 0; i < chunks.length; i += 1) {
          if (playbackEpochRef.current !== epoch) return;
          const synth = await synthesizeVoiceSpeech({
            text: chunks[i]!,
            locale: targetLocale,
            signal: controller.signal,
          });
          if (playbackEpochRef.current !== epoch) return;
          fetchedBlobs.push(synth.audioBlob);
          lastProvider = synth.providerUsed;
          anyFallback = anyFallback || synth.fallbackUsed;
          totalLatency += synth.latencyMs;

          await playAudioBlob(synth.audioBlob, epoch);
        }

        if (playbackEpochRef.current === epoch) {
          cachedAudioBlobsRef.current = {
            key: cacheKey,
            blobs: fetchedBlobs,
            provider: lastProvider,
            fallbackUsed: anyFallback,
            latencyMs: totalLatency,
          };
          setLastProviderMeta((prev) => ({
            ...prev,
            ttsProvider: lastProvider,
            fallbackUsed: Boolean(prev?.fallbackUsed || anyFallback),
            latencyMs: totalLatency,
          }));
          setOrbState("idle");
        }
      } catch (err) {
        if (playbackEpochRef.current !== epoch) return;
        const normalized = normalizeVoiceError(err);
        if (normalized.code === "ABORTED") {
          setOrbState("interrupted");
          return;
        }
        const failOrb: VoiceOrbState =
          normalized.code === "PROVIDER_UNAVAILABLE" ? "unavailable" : "error";
        emitError(normalized.code, normalized.message, failOrb);
      } finally {
        if (requestAbortRef.current === controller) {
          requestAbortRef.current = null;
        }
      }
    },
    [
      activeVoiceLocale,
      consentGranted,
      emitError,
      locale,
      playAudioBlob,
      serviceMode,
      setActiveVoiceLocale,
      stopActivePlayback,
      voiceUi.consentRequired,
    ],
  );

  const replayLastReply = useCallback(async () => {
    if (!lastSpokenTextRef.current) return;
    await speakReply(lastSpokenTextRef.current, lastSpokenLocaleRef.current);
  }, [speakReply]);

  const applyLocaleSwitch = useCallback(
    (nextLocale: SupportedLocale) => {
      setStoreLocale(nextLocale);
      if (typeof document !== "undefined") {
        document.cookie = `nsr_locale=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.lang = nextLocale;
      }
      onLocaleChange?.(nextLocale);
      setDetectedLocaleNotice(null);
      if (serviceMode === "live") {
        void syncCustomerLocalePreference(nextLocale).catch(() => undefined);
      }
    },
    [onLocaleChange, serviceMode, setStoreLocale],
  );

  const acceptDetectedLocaleSwitch = useCallback(() => {
    if (!detectedLocaleNotice) return;
    applyLocaleSwitch(detectedLocaleNotice.detectedLocale);
  }, [applyLocaleSwitch, detectedLocaleNotice]);

  const dismissDetectedLocaleSwitch = useCallback(() => {
    setDetectedLocaleNotice(null);
  }, []);

  const startListening = useCallback(async () => {
    setErrorMessage(null);
    setErrorCode(null);
    stopActivePlayback(false);

    if (serviceMode === "mock") {
      setOrbState("listening");
      mockSttStopRef.current = startBrowserSpeechRecognition(locale, {
        onTranscript: (transcript) => {
          setOrbState("idle");
          mockSttStopRef.current = null;
          if (transcript.trim()) {
            void onTranscriptReady?.({
              transcript,
              detectedLocale: locale,
              languageSwitched: false,
              inputMode: "voice",
              confidence: null,
              providerUsed: "browser_web_speech_preview",
            });
          }
        },
        onError: (msg) => {
          mockSttStopRef.current = null;
          setOrbState(msg.toLowerCase().includes("unavailable") ? "unavailable" : "idle");
          setErrorCode(msg.toLowerCase().includes("unavailable") ? "MIC_UNAVAILABLE" : "UNKNOWN_ERROR");
          setErrorMessage(msg);
          onVoiceError?.(msg, "MIC_UNAVAILABLE");
        },
        onEnd: () => {
          mockSttStopRef.current = null;
          setOrbState((prev) => (prev === "listening" ? "idle" : prev));
        },
      });
      return;
    }

    if (!consentGranted) {
      emitError("CONSENT_REQUIRED", voiceUi.consentRequired, "idle");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      emitError("MIC_UNAVAILABLE", voiceUi.micUnavailable, "unavailable");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordedChunksRef.current = [];

      const startedAt = Date.now();
      let hasHeardSpeech = false;
      let silenceStartedAt: number | null = null;

      // Audio level meter + optional Hands-Free VAD
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          analyserTimerRef.current = window.setInterval(() => {
            analyser.getByteTimeDomainData(data);
            let sumSquares = 0;
            for (let i = 0; i < data.length; i += 1) {
              const norm = ((data[i] ?? 128) - 128) / 128;
              sumSquares += norm * norm;
            }
            const rms = Math.sqrt(sumSquares / Math.max(1, data.length));
            setMicLevel(Math.min(1, rms * 4));

            const elapsed = Date.now() - startedAt;
            if (elapsed > 45000 && recorder.state === "recording") {
              recorder.stop();
              return;
            }
            if (effectiveHandsFree) {
              if (rms > 0.03) {
                hasHeardSpeech = true;
                silenceStartedAt = null;
              } else if (hasHeardSpeech && elapsed > 700) {
                if (silenceStartedAt === null) {
                  silenceStartedAt = Date.now();
                } else if (Date.now() - silenceStartedAt >= 1400 && recorder.state === "recording") {
                  recorder.stop();
                }
              }
            }
          }, 100);
        } catch {
          // Proceed without live RMS meter if AudioContext fails
        }
      }

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        clearAudioMonitor();
        const blobType = recorder.mimeType || mimeType || "audio/webm";
        const audioBlob = new Blob(recordedChunksRef.current, { type: blobType });
        recordedChunksRef.current = [];
        recorderRef.current = null;

        if (audioBlob.size === 0) {
          setOrbState("idle");
          return;
        }

        const controller = new AbortController();
        requestAbortRef.current = controller;
        setOrbState("transcribing");

        void transcribeVoiceAudio({
          audioBlob,
          expectedLocale: activeVoiceLocale,
          autoDetect: true,
          signal: controller.signal,
        })
          .then(async (sttResult) => {
            setLastProviderMeta((prev) => ({
              ...prev,
              sttProvider: sttResult.providerUsed,
              fallbackUsed: Boolean(prev?.fallbackUsed || sttResult.fallbackUsed),
              latencyMs: sttResult.processingLatencyMs,
              confidence: sttResult.confidence,
            }));

            // Dynamically track the spoken language for the active conversation session
            setActiveVoiceLocale(sttResult.detectedLocale);

            if (sttResult.detectedLocale !== locale) {
              if (autoSwitchLocale) {
                applyLocaleSwitch(sttResult.detectedLocale);
              } else {
                setDetectedLocaleNotice({
                  detectedLocale: sttResult.detectedLocale,
                  previousLocale: locale,
                  transcript: sttResult.transcript,
                });
              }
            } else {
              setDetectedLocaleNotice(null);
            }

            if (sttResult.transcript.trim()) {
              setOrbState("processing");
              await onTranscriptReady?.({
                transcript: sttResult.transcript,
                detectedLocale: sttResult.detectedLocale,
                languageSwitched: sttResult.languageSwitched || sttResult.detectedLocale !== locale,
                inputMode: "voice",
                confidence: sttResult.confidence,
                providerUsed: sttResult.providerUsed,
              });
            }
            setOrbState((prev) => (prev === "speaking" || prev === "interrupted" ? prev : "idle"));
          })
          .catch((err) => {
            const normalized = normalizeVoiceError(err);
            if (normalized.code === "ABORTED") {
              setOrbState("idle");
              return;
            }
            const nextErrOrb: VoiceOrbState =
              normalized.code === "PROVIDER_UNAVAILABLE" || normalized.code === "MIC_UNAVAILABLE"
                ? "unavailable"
                : "error";
            emitError(normalized.code, normalized.message, nextErrOrb);
          })
          .finally(() => {
            if (requestAbortRef.current === controller) {
              requestAbortRef.current = null;
            }
          });
      };

      recorder.start(250);
      setOrbState("listening");
    } catch (err) {
      clearAudioMonitor();
      const normalized = normalizeVoiceError(err);
      const nextOrb: VoiceOrbState =
        normalized.code === "MIC_UNAVAILABLE" ? "unavailable" : "idle";
      emitError(normalized.code, normalized.message, nextOrb);
    }
  }, [
    activeVoiceLocale,
    applyLocaleSwitch,
    autoSwitchLocale,
    clearAudioMonitor,
    consentGranted,
    effectiveHandsFree,
    emitError,
    locale,
    onTranscriptReady,
    onVoiceError,
    serviceMode,
    setActiveVoiceLocale,
    stopActivePlayback,
    voiceUi.consentRequired,
    voiceUi.micUnavailable,
  ]);

  const toggleListening = useCallback(async () => {
    if (orbState === "listening") {
      stopListening();
      return;
    }
    if (orbState === "speaking") {
      stopActivePlayback(true);
      await startListening();
      return;
    }
    await startListening();
  }, [orbState, startListening, stopActivePlayback, stopListening]);

  return {
    orbState,
    activeVoiceLocale,
    setActiveVoiceLocale,
    setOrbState,
    isRecording: orbState === "listening",
    isProcessing: orbState === "transcribing" || orbState === "processing" || orbState === "generating",
    isSpeaking: orbState === "speaking",
    isHandsFreeActive: effectiveHandsFree,
    autoSpeak: effectiveAutoSpeak,
    micLevel,
    errorMessage,
    errorCode,
    detectedLocaleNotice,
    lastProviderMeta,
    canReplay,
    toggleListening,
    startListening,
    stopListening,
    speakReply,
    replayLastReply,
    interruptSpeaking,
    acceptDetectedLocaleSwitch,
    dismissDetectedLocaleSwitch,
    clearError: () => {
      setErrorMessage(null);
      setErrorCode(null);
    },
  };
}
