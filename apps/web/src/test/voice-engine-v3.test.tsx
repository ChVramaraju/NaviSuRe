import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { AssistantVoiceOrb } from "@/features/ai-assistant/components/AssistantVoiceOrb";
import type { VoiceOrbState } from "@/features/ai-assistant/model/aiAssistantTypes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES } from "@navisure/shared-config";
import { LOCALE_MESSAGES } from "@/i18n/messages";
import { useUiStore } from "@/stores/ui-store";
import {
  VoiceClientError,
  splitSpeechTextChunks,
  syncCustomerLocalePreference,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from "@/features/ai-assistant/services/voiceApiClient";
import { resolveVoiceBcp47 } from "@/features/ai-assistant/services/voiceServiceAdapters";
import { useMultilingualVoiceSession } from "@/features/ai-assistant/hooks/useMultilingualVoiceSession";
import * as liveAdapter from "@/services/live-adapter";

describe("Stage V3 — Shared Multilingual Frontend Voice Engine", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUiStore.setState({
      locale: "en",
      voiceAutoSpeak: true,
      voiceHandsFree: false,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("provides complete native voiceUi translations and BCP-47 mappings across all 9 locales", () => {
    for (const loc of SUPPORTED_LOCALES) {
      const ui = LOCALE_MESSAGES[loc].voiceUi;
      expect(ui.micStart.trim().length).toBeGreaterThan(2);
      expect(ui.stopSpeaking.trim().length).toBeGreaterThan(2);
      expect(ui.replayAudio.trim().length).toBeGreaterThan(2);
      expect(ui.consentRequired.trim().length).toBeGreaterThan(5);
      expect(resolveVoiceBcp47(loc)).toMatch(/^[a-z]{2}-IN$/);
    }
  });

  it("splits long multilingual text at natural punctuation boundaries", () => {
    const sample =
      "आपकी टर्म बीमा सुरक्षा ₹1.5 करोड़ होनी चाहिए। कृपया अपने मौजूदा कर्ज़ की पुष्टि करें। PolicyLens क्लॉज़ भी देखें। " +
      "यह सहायता केवल मार्गदर्शन के लिए है। ".repeat(8);
    const chunks = splitSpeechTextChunks(sample, 160);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(160);
    }
  });

  it("transcribeVoiceAudio & synthesizeVoiceSpeech upload multipart audio, retry once on 401, and normalize errors", async () => {
    vi.spyOn(liveAdapter, "getBrowserAccessToken").mockResolvedValue("expired-token");
    vi.spyOn(liveAdapter, "refreshBrowserLiveSession").mockResolvedValue("fresh-token");

    const mockFetch = vi
      .fn()
      // 1st attempt: 401 -> triggers refresh retry
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Token expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      )
      // 2nd attempt: 200 STT success
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transcript: "मेरा कवर ₹1 करोड़ है",
            detected_locale: "hi",
            expected_locale: "en",
            confidence: null,
            script_locale: "hi",
            provider_used: "sarvam",
            model_used: "saaras:v3",
            processing_latency_ms: 412,
            language_switched: true,
            fallback_used: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      // 3rd attempt: TTS audio/wav success
      .mockResolvedValueOnce(
        new Response(new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]), {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "X-Voice-Provider": "sarvam",
            "X-Voice-Model": "bulbul:v3",
            "X-Voice-Locale": "hi",
            "X-Voice-Id": "shubh",
            "X-Voice-Latency-Ms": "620",
            "X-Voice-Fallback-Used": "false",
            "X-Voice-Sample-Rate": "22050",
          },
        }),
      )
      // 4th attempt: HTTP 429 rate limit
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Too many voice turns" }), {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "15",
          },
        }),
      );

    vi.stubGlobal("fetch", mockFetch);

    const stt = await transcribeVoiceAudio({
      audioBlob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" }),
      expectedLocale: "en",
    });

    expect(stt.transcript).toBe("मेरा कवर ₹1 करोड़ है");
    expect(stt.detectedLocale).toBe("hi");
    expect(stt.confidence).toBeNull();
    expect(stt.languageSwitched).toBe(true);
    expect(stt.providerUsed).toBe("sarvam");
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondHeaders = mockFetch.mock.calls[1]?.[1]?.headers as Headers;
    expect(secondHeaders.get("Authorization")).toBe("Bearer fresh-token");

    const tts = await synthesizeVoiceSpeech({
      text: "नमस्ते",
      locale: "hi",
    });
    expect(tts.providerUsed).toBe("sarvam");
    expect(tts.sampleRate).toBe(22050);
    expect(tts.audioBlob.size).toBe(8);

    await expect(
      synthesizeVoiceSpeech({ text: "नमस्ते", locale: "hi" }),
    ).rejects.toMatchObject({
      name: "VoiceClientError",
      code: "RATE_LIMITED",
      status: 429,
      retryAfterSeconds: 15,
    } satisfies Partial<VoiceClientError>);
  });

  it("syncCustomerLocalePreference skips unauthenticated calls and PATCHes when signed in", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ status: "saved_live", preferredLocale: "te", updatedAt: "2026-12-15T12:00:00Z" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    const tokenSpy = vi.spyOn(liveAdapter, "getBrowserAccessToken").mockResolvedValueOnce(null);
    const anonResult = await syncCustomerLocalePreference("te");
    expect(anonResult).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();

    tokenSpy.mockResolvedValue("valid-jwt");
    const liveResult = await syncCustomerLocalePreference("te");
    expect(liveResult?.preferredLocale).toBe("te");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(String(mockFetch.mock.calls[0]?.[0])).toContain("/api/v1/customer/preferences");
  });

  it("in live mode, never falls back silently to Web Speech when MediaRecorder is unavailable", async () => {
    vi.stubGlobal("MediaRecorder", undefined);
    const onVoiceError = vi.fn();

    const { result } = renderHook(() =>
      useMultilingualVoiceSession({
        serviceMode: "live",
        locale: "en",
        onVoiceError,
      }),
    );

    await act(async () => {
      await result.current.startListening();
    });

    expect(result.current.orbState).toBe("unavailable");
    expect(result.current.errorCode).toBe("MIC_UNAVAILABLE");
    expect(onVoiceError).toHaveBeenCalledTimes(1);
  });

  it("captures MediaRecorder audio, detects language switch, plays TTS WAV, interrupts cleanly, and caches replay", async () => {
    vi.spyOn(liveAdapter, "getBrowserAccessToken").mockResolvedValue("live-token");

    const mockFetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/ai/voice/transcribe")) {
        return new Response(
          JSON.stringify({
            transcript: "నాకు టర్మ్ ప్లాన్ వివరాలు కావాలి",
            detected_locale: "te",
            expected_locale: "en",
            confidence: 0.94,
            script_locale: "te",
            provider_used: "sarvam",
            model_used: "saaras:v3",
            processing_latency_ms: 350,
            language_switched: true,
            fallback_used: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/ai/voice/synthesize")) {
        return new Response(new Uint8Array([82, 73, 70, 70, 10, 20]), {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "X-Voice-Provider": "sarvam",
            "X-Voice-Model": "bulbul:v3",
            "X-Voice-Locale": "te",
            "X-Voice-Id": "shubh",
            "X-Voice-Latency-Ms": "410",
            "X-Voice-Fallback-Used": "false",
          },
        });
      }
      return new Response(
        JSON.stringify({ status: "saved_live", preferredLocale: "te", updatedAt: "2026-12-15T12:00:00Z" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    class FakeMediaRecorder {
      state: "inactive" | "recording" = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      static isTypeSupported = () => true;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }

    let triggerLatestAudioEnded: (() => void) | null = null;
    class FakeAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause = vi.fn();
      removeAttribute = vi.fn();
      load = vi.fn();
      play(): Promise<void> {
        const endFn = this.onended;
        triggerLatestAudioEnded = () => endFn?.();
        return Promise.resolve();
      }
    }

    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    vi.stubGlobal("Audio", FakeAudio);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-audio");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });

    const onTranscriptReady = vi.fn();
    const { result } = renderHook(() =>
      useMultilingualVoiceSession({
        serviceMode: "live",
        locale: "en",
        onTranscriptReady,
      }),
    );

    await act(async () => {
      await result.current.toggleListening();
    });
    expect(result.current.orbState).toBe("listening");

    await act(async () => {
      result.current.stopListening();
    });

    await waitFor(() => expect(onTranscriptReady).toHaveBeenCalledTimes(1));
    expect(onTranscriptReady).toHaveBeenCalledWith(
      expect.objectContaining({
        transcript: "నాకు టర్మ్ ప్లాన్ వివరాలు కావాలి",
        detectedLocale: "te",
        languageSwitched: true,
        inputMode: "voice",
      }),
    );
    expect(result.current.detectedLocaleNotice?.detectedLocale).toBe("te");
    expect(result.current.activeVoiceLocale).toBe("te");

    // Verify transcribe request includes auto_detect="true" by default
    const sttForm = mockFetch.mock.calls.find((c) => String(c[0]).includes("/transcribe"))?.[1]?.body as FormData;
    expect(sttForm?.get("auto_detect")).toBe("true");

    // Accept detected language switch -> updates store & calls PATCH /customer/preferences
    act(() => {
      result.current.acceptDetectedLocaleSwitch();
    });
    expect(useUiStore.getState().locale).toBe("te");
    expect(result.current.detectedLocaleNotice).toBeNull();

    // Speak reply -> calls /synthesize -> enters speaking state -> finish playback
    let speakPromise!: Promise<void>;
    act(() => {
      speakPromise = result.current.speakReply("మీ కుటుంబ రక్షణ కోసం సూచన.", "te");
    });
    await waitFor(() => expect(result.current.orbState).toBe("speaking"));
    act(() => {
      triggerLatestAudioEnded?.();
    });
    await act(async () => {
      await speakPromise;
    });
    expect(result.current.orbState).toBe("idle");
    expect(result.current.canReplay).toBe(true);

    const synthCallsAfterFirstSpeak = mockFetch.mock.calls.filter((c) =>
      String(c[0]).includes("/synthesize"),
    ).length;
    expect(synthCallsAfterFirstSpeak).toBe(1);

    // Replay uses cached blob without another /synthesize fetch, and interruptSpeaking stops playback
    act(() => {
      void result.current.replayLastReply();
    });
    await waitFor(() => expect(result.current.orbState).toBe("speaking"));
    act(() => {
      result.current.interruptSpeaking();
    });
    expect(result.current.orbState).toBe("interrupted");
    const synthCallsAfterReplay = mockFetch.mock.calls.filter((c) =>
      String(c[0]).includes("/synthesize"),
    ).length;
    expect(synthCallsAfterReplay).toBe(1);
  });

  it("renders all 9 explicit voice states cleanly in AssistantVoiceOrb", () => {
    const states: Array<[VoiceOrbState, RegExp]> = [
      ["idle", /^Ready$/i],
      ["listening", /Listening/i],
      ["transcribing", /Transcribing/i],
      ["processing", /Processing/i],
      ["generating", /Generating response/i],
      ["speaking", /Speaking/i],
      ["interrupted", /Interrupted/i],
      ["error", /^Error$/i],
      ["unavailable", /Provider unavailable/i],
    ];
    for (const [state, pattern] of states) {
      const { unmount } = render(
        <AssistantVoiceOrb orbState={state} personaTitle="NaviSuRe AI" onPress={vi.fn()} />,
      );
      expect(screen.getByTestId("voice-orb-status-text")).toHaveTextContent(pattern);
      unmount();
    }
  });
});
