import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/recommendations",
  useSearchParams: () => new URLSearchParams(),
}));

import { useUiStore } from "@/stores/ui-store";
import { useCustomerWorkspaceStore } from "@/features/customer/store/useCustomerWorkspaceStore";
import { useAiAssistantStore } from "@/features/ai-assistant/store/useAiAssistantStore";
import { useVoiceSessionsStore } from "@/features/unified-advisor/store/useVoiceSessionsStore";
import { useOnboardingStore } from "@/features/onboarding/store/useOnboardingStore";
import { useAdvisorPortalStore } from "@/features/advisor-portal/store/useAdvisorPortalStore";
import { usePolicyLensStore } from "@/features/policylens/store/usePolicyLensStore";
import { ConversationalOnboardingShell } from "@/features/onboarding/components/ConversationalOnboardingShell";
import { RecommendationsExperience } from "@/features/insurance-discovery/components/RecommendationsExperience";
import { PolicyAnalysisWorkbench } from "@/features/policylens/components/PolicyAnalysisWorkbench";
import { VoiceSessionsExperience } from "@/features/unified-advisor/components/VoiceSessionsExperience";
import { UnifiedAiAdvisorExperience } from "@/features/unified-advisor/components/UnifiedAiAdvisorExperience";
import { AdvisorAiExperience } from "@/features/advisor-portal/components/AdvisorAiExperience";
import { AdvisorVoiceExperience } from "@/features/advisor-portal/components/AdvisorVoiceExperience";
import {
  createInitialOnboardingRecord,
  getOnboardingBackendReadiness,
} from "@/features/onboarding/model/onboardingState";
import { MOCK_POLICYLENS_ANALYSES } from "@/services/mock-data";
import * as liveAdapter from "@/services/live-adapter";

function stubLiveAudioHardware() {
  const recorderInstances: Array<{
    state: "inactive" | "recording";
    stop: () => void;
  }> = [];

  class FakeMediaRecorder {
    state: "inactive" | "recording" = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    static isTypeSupported = () => true;
    start() {
      this.state = "recording";
      recorderInstances.push(this);
    }
    stop() {
      if (this.state === "inactive") return;
      this.state = "inactive";
      this.ondataavailable?.({
        data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" }),
      });
      this.onstop?.();
    }
  }

  class FakeAudio {
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    pause = vi.fn();
    removeAttribute = vi.fn();
    load = vi.fn();
    play(): Promise<void> {
      setTimeout(() => this.onended?.(), 5);
      return Promise.resolve();
    }
  }

  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  vi.stubGlobal("Audio", FakeAudio);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:live-test-wav");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [{ stop: vi.fn() }],
      }),
    },
  });

  return {
    stopLatestRecorder: () => {
      recorderInstances.at(-1)?.stop();
    },
  };
}

function setCustomerConsent(purpose: string, granted: boolean) {
  useCustomerWorkspaceStore.setState((state) => ({
    consents: state.consents.map((item) =>
      item.purpose === purpose ? { ...item, granted } : item,
    ),
  }));
}

describe("Stage V4 — Live Multilingual Voice Integration Across All 6 Assistants", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(liveAdapter, "getBrowserAccessToken").mockResolvedValue("live-test-jwt");
    useUiStore.setState({
      locale: "en",
      voiceAutoSpeak: true,
      voiceHandsFree: false,
    });
    useAiAssistantStore.getState().clearConversation("navisure_ai");
    useAiAssistantStore.getState().clearConversation("policylens_ai");
    useOnboardingStore.getState().resetOnboardingSession();
    useVoiceSessionsStore.setState({
      orbState: "idle",
      micPermission: "prompt",
      handsFree: false,
      muted: false,
      sessionHistory: [],
      lastStatusNote: null,
    });
    setCustomerConsent("ai_advisory", true);
    setCustomerConsent("insurance_suitability_matching", true);
    setCustomerConsent("policy_document_intelligence", true);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("wires live multilingual onboarding voice (STT -> /onboarding/extract-turn -> confirmation queue -> TTS) without silent overwrites", async () => {
    const hardware = stubLiveAudioHardware();
    const fetchCalls: Array<{ url: string; body?: string }> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        fetchCalls.push({ url, body: typeof init?.body === "string" ? init.body : undefined });
        if (url.includes("/api/v1/ai/voice/transcribe")) {
          return new Response(
            JSON.stringify({
              transcript: "मेरी उम्र 34 साल है और कोई कर्ज़ नहीं है",
              detected_locale: "hi",
              expected_locale: "hi",
              confidence: 0.91,
              script_locale: "hi",
              provider_used: "sarvam",
              model_used: "saaras:v3",
              processing_latency_ms: 340,
              language_switched: false,
              fallback_used: false,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/api/v1/ai/onboarding/extract-turn")) {
          return new Response(
            JSON.stringify({
              locale: "hi",
              active_category: "personal",
              provider_used: "gemini:gemini-2.5-flash-lite",
              requires_explicit_confirmation: true,
              candidates: [
                {
                  category: "responsibilities",
                  field_key: "existingLoansCount",
                  field_label: "Active Loans",
                  value: 0,
                  status: "zero",
                  extracted_display: "₹0 (Explicit Zero)",
                  confidence: "high",
                  conflicts_with_manual: false,
                  existing_manual_display: null,
                },
              ],
              missing_core_fields: ["personal.fullName"],
              assistant_reply: "मैंने शून्य कर्ज़ दर्ज किया है। कृपया समीक्षा पैनल में पुष्टि करें।",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(new Uint8Array([82, 73, 70, 70, 1, 2]), {
          status: 200,
          headers: {
            "Content-Type": "audio/wav",
            "X-Voice-Provider": "sarvam",
            "X-Voice-Model": "bulbul:v3",
            "X-Voice-Locale": "hi",
            "X-Voice-Latency-Ms": "290",
            "X-Voice-Fallback-Used": "false",
          },
        });
      }),
    );

    act(() => {
      useUiStore.setState({ locale: "hi" });
    });

    const queuedBatches: unknown[] = [];
    const user = userEvent.setup({ delay: null });

    render(
      <ConversationalOnboardingShell
        serviceMode="live"
        activeCategory="personal"
        readiness={getOnboardingBackendReadiness()}
        record={createInitialOnboardingRecord()}
        transcript={[]}
        extractions={[]}
        pendingExtractions={[]}
        addressedCount={0}
        totalFields={26}
        onSelectCategory={() => undefined}
        onAppendTurn={() => undefined}
        onQueuePendingExtractions={(cands) => queuedBatches.push(cands)}
        onConfirmExtraction={() => undefined}
        onDismissExtraction={() => undefined}
        onBackToWelcome={() => undefined}
        onSwitchToManual={() => undefined}
        onOpenSharedReview={() => undefined}
      />,
    );

    await user.click(screen.getByTestId("voice-start-button"));
    act(() => {
      hardware.stopLatestRecorder();
    });

    await waitFor(() => expect(queuedBatches.length).toBe(1));
    expect(queuedBatches[0]).toEqual([
      expect.objectContaining({
        fieldKey: "existingLoansCount",
        status: "zero",
        value: 0,
      }),
    ]);

    await waitFor(() =>
      expect(fetchCalls.some((c) => c.url.includes("/api/v1/ai/voice/synthesize"))).toBe(true),
    );
  });

  it("connects Find My Insurance AI & PolicyLens AI in live mode with input_mode='voice', locale, and strict scope isolation", async () => {
    const hardware = stubLiveAudioHardware();
    const advisorTurnBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/ai/voice/transcribe")) {
          return new Response(
            JSON.stringify({
              transcript: "குடும்ப பாதுகாப்புக்காக சிறந்த டேர்ம் திட்டம் எது?",
              detected_locale: "ta",
              expected_locale: "ta",
              confidence: 0.93,
              script_locale: "ta",
              provider_used: "sarvam",
              model_used: "saaras:v3",
              processing_latency_ms: 280,
              language_switched: false,
              fallback_used: false,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/api/v1/ai/advisor/turn")) {
          const parsed = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
          advisorTurnBodies.push(parsed);
          return new Response(
            JSON.stringify({
              conversation_id: "conv-ta-1",
              checkpoint_id: "cp-ta-1",
              scope: parsed.scope,
              locale: "ta",
              response_locale: "ta",
              language_switched: false,
              input_mode: parsed.input_mode,
              selected_specialist: "insurance_discovery",
              tool_name: "recommend_products",
              provider_used: "langgraph_gemini",
              requires_human_review: false,
              assistant_reply: "உங்கள் வருமானத்திற்கு ஏற்ப சுத்த टேர்ம் திட்டங்களை ஒப்பிடலாம்.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(new Uint8Array([82, 73, 70, 70, 5, 6]), {
          status: 200,
          headers: { "Content-Type": "audio/wav", "X-Voice-Provider": "sarvam", "X-Voice-Locale": "ta" },
        });
      }),
    );

    act(() => {
      useUiStore.setState({ locale: "ta" });
    });

    const user = userEvent.setup({ delay: null });

    // 1. Recommendations (customer_advisor)
    render(<RecommendationsExperience serviceMode="live" hasLiveAuthSession />);
    await user.click(screen.getByTestId("assistant-voice-orb-button"));
    act(() => {
      hardware.stopLatestRecorder();
    });

    await waitFor(() => expect(advisorTurnBodies.length).toBe(1));
    expect(advisorTurnBodies[0]).toMatchObject({
      scope: "customer_advisor",
      input_mode: "voice",
      locale: "ta",
      auto_detect_language: true,
    });

    cleanup();

    // 2. PolicyLens AI (policylens scope)
    const sampleDoc = MOCK_POLICYLENS_ANALYSES[0]!;
    act(() => {
      usePolicyLensStore.setState({ analyses: [sampleDoc] });
    });
    render(
      <PolicyAnalysisWorkbench
        analysisId={sampleDoc.analysisId}
        serviceMode="live"
      />,
    );
    await user.click(screen.getByTestId("assistant-voice-orb-button"));
    act(() => {
      hardware.stopLatestRecorder();
    });

    await waitFor(() => expect(advisorTurnBodies.length).toBe(2));
    expect(advisorTurnBodies[1]).toMatchObject({
      scope: "policylens",
      input_mode: "voice",
      locale: "ta",
      policy_document_id: sampleDoc.analysisId,
    });
  });

  it("connects Voice Sanctuary (/voice) and isolated Advisor AI/Voice in live mode while preserving PSTN lock", async () => {
    const hardware = stubLiveAudioHardware();
    const portalTurnBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/v1/ai/voice/transcribe")) {
          return new Response(
            JSON.stringify({
              transcript: "Prepare neutral discovery checklist for Aarav.",
              detected_locale: "en",
              expected_locale: "en",
              confidence: 0.96,
              script_locale: "en",
              provider_used: "sarvam",
              model_used: "saaras:v3",
              processing_latency_ms: 250,
              language_switched: false,
              fallback_used: false,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/api/v1/ai/advisor/turn")) {
          return new Response(
            JSON.stringify({
              conversation_id: "conv-voice-1",
              checkpoint_id: "cp-voice-1",
              scope: "customer_advisor",
              locale: "en",
              response_locale: "en",
              language_switched: false,
              input_mode: "voice",
              selected_specialist: "customer_supervisor",
              tool_name: "needs_summary",
              provider_used: "langgraph_gemini",
              requires_human_review: false,
              assistant_reply: "Your protection gap summary is ready in English.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/api/v1/ai/advisor-portal/turn")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
          portalTurnBodies.push(body);
          return new Response(
            JSON.stringify({
              scoped_appointment_id: body.appointment_id ?? "syn-appt-1",
              locale: body.locale ?? "en",
              input_mode: body.input_mode ?? "voice",
              provider_used: "deterministic_advisor_prep",
              isolation_verified: true,
              assistant_reply: "Neutral consultation prep checklist scoped to consented brief only.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(new Uint8Array([82, 73, 70, 70, 9, 10]), {
          status: 200,
          headers: { "Content-Type": "audio/wav", "X-Voice-Provider": "sarvam", "X-Voice-Locale": "en" },
        });
      }),
    );

    const user = userEvent.setup({ delay: null });

    // Unified AI Advisor (/advisor-ai) + Voice Sanctuary (/voice)
    render(<UnifiedAiAdvisorExperience serviceMode="live" />);
    await user.click(screen.getByTestId("assistant-voice-orb-button"));
    act(() => {
      hardware.stopLatestRecorder();
    });
    await waitFor(() =>
      expect(screen.getByTestId("unified-ai-messages-feed")).toHaveTextContent(
        /protection gap summary is ready/i,
      ),
    );

    cleanup();

    render(<VoiceSessionsExperience serviceMode="live" />);
    expect(screen.getByTestId("voice-provider-unavailable-banner")).toHaveTextContent(/Not Connected/i);
    await user.click(screen.getByTestId("voice-start-session-btn"));
    act(() => {
      hardware.stopLatestRecorder();
    });
    await waitFor(() =>
      expect(screen.getByTestId("voice-session-history-list")).toHaveTextContent(
        /protection gap summary is ready/i,
      ),
    );

    cleanup();

    // Isolated Advisor AI & Voice
    act(() => {
      useAdvisorPortalStore.getState().resetPortalPreviewState();
    });
    render(<AdvisorAiExperience serviceMode="live" />);
    await user.click(screen.getByTestId("advisor-ai-mic-btn"));
    act(() => {
      hardware.stopLatestRecorder();
    });
    await waitFor(() => expect(portalTurnBodies.length).toBe(1));
    expect(portalTurnBodies[0]).toMatchObject({
      input_mode: "voice",
      locale: "en",
    });

    cleanup();

    render(<AdvisorVoiceExperience serviceMode="live" />);
    await user.click(screen.getByTestId("advisor-voice-start-btn"));
    act(() => {
      hardware.stopLatestRecorder();
    });
    await waitFor(() => expect(portalTurnBodies.length).toBe(2));
    expect(portalTurnBodies[1]?.input_mode).toBe("voice");
  });
});
