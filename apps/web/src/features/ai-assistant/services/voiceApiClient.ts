"use client";

import { ApiClientError } from "@navisure/api-client";
import type { SupportedLocale } from "@navisure/shared-config";
import type {
  VoiceGatewayCapabilities,
  VoiceSynthesisResult,
  VoiceTranscribeResult,
} from "@navisure/shared-types";
import {
  buildLiveApiUrl,
  getBrowserAccessToken,
  refreshBrowserLiveSession,
} from "@/services/live-adapter";
import type {
  AdvisorPortalVoiceTurnResponse,
  OnboardingVoiceExtractCandidate,
  OnboardingVoiceExtractResponse,
  VoiceClientErrorCode,
  VoiceTurnInputMode,
} from "../model/aiAssistantTypes";

export class VoiceClientError extends Error {
  readonly code: VoiceClientErrorCode;
  readonly status: number;
  readonly retryAfterSeconds: number | null;
  readonly serverDetail: string;

  constructor(
    message: string,
    code: VoiceClientErrorCode,
    status = 500,
    retryAfterSeconds: number | null = null,
    serverDetail = "",
  ) {
    super(message);
    this.name = "VoiceClientError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.serverDetail = serverDetail;
  }
}

export interface LiveAdvisorTurnResponse {
  conversationId: string;
  checkpointId: string;
  scope: "customer_advisor" | "policylens";
  locale: SupportedLocale;
  responseLocale: SupportedLocale;
  languageSwitched: boolean;
  inputMode: VoiceTurnInputMode;
  selectedSpecialist: string;
  toolName: string;
  providerUsed: string;
  requiresHumanReview: boolean;
  assistantReply: string;
  mlIntent: string | null;
  retrievalMethod: string | null;
  retrievedChunkCount: number;
}

function mapHttpStatusToErrorCode(status: number): VoiceClientErrorCode {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "CONSENT_REQUIRED";
  if (status === 413) return "AUDIO_TOO_LARGE";
  if (status === 415 || status === 422) return "UNSUPPORTED_AUDIO";
  if (status === 429) return "RATE_LIMITED";
  if (status === 502 || status === 503 || status === 504) return "PROVIDER_UNAVAILABLE";
  return "UNKNOWN_ERROR";
}

export function normalizeVoiceError(err: unknown): VoiceClientError {
  if (err instanceof VoiceClientError) {
    return err;
  }
  if (err instanceof DOMException) {
    if (err.name === "AbortError") {
      return new VoiceClientError("Voice request interrupted.", "ABORTED", 0);
    }
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return new VoiceClientError(
        "Microphone permission was denied.",
        "PERMISSION_DENIED",
        0,
      );
    }
    if (err.name === "NotFoundError" || err.name === "NotSupportedError") {
      return new VoiceClientError(
        "Microphone hardware or MediaRecorder API is unavailable.",
        "MIC_UNAVAILABLE",
        0,
      );
    }
  }
  if (err instanceof ApiClientError) {
    return new VoiceClientError(
      err.message,
      mapHttpStatusToErrorCode(err.status),
      err.status,
      null,
      err.message,
    );
  }
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return new VoiceClientError("Voice request interrupted.", "ABORTED", 0);
    }
    return new VoiceClientError(
      err.message || "Voice request failed.",
      "PROVIDER_UNAVAILABLE",
      503,
      null,
      err.message,
    );
  }
  return new VoiceClientError("Voice request failed.", "UNKNOWN_ERROR", 500);
}

async function extractResponseError(response: Response): Promise<VoiceClientError> {
  let detail = "";
  try {
    const raw = await response.text();
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { detail?: unknown; message?: unknown };
        if (typeof parsed.detail === "string") {
          detail = parsed.detail;
        } else if (typeof parsed.message === "string") {
          detail = parsed.message;
        } else {
          detail = raw;
        }
      } catch {
        detail = raw;
      }
    }
  } catch {
    // Ignore body parse issues
  }
  const retryHeader = response.headers.get("Retry-After");
  const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : Number.NaN;
  const retryAfterSeconds = Number.isFinite(parsedRetry) ? parsedRetry : null;
  const code = mapHttpStatusToErrorCode(response.status);
  return new VoiceClientError(
    detail || `Voice service request failed (${response.status}).`,
    code,
    response.status,
    retryAfterSeconds,
    detail,
  );
}

async function fetchWithBearerRetry(
  path: string,
  init: RequestInit,
): Promise<Response> {
  const token = await getBrowserAccessToken();
  const buildHeaders = (bearer: string | null): Headers => {
    const headers = new Headers(init.headers);
    const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
    if (init.body && !isForm && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (bearer && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${bearer}`);
    }
    return headers;
  };

  let response: Response;
  try {
    response = await fetch(buildLiveApiUrl(path), {
      ...init,
      headers: buildHeaders(token),
    });
  } catch (err) {
    throw normalizeVoiceError(err);
  }

  if (response.status === 401) {
    const refreshedToken = await refreshBrowserLiveSession();
    if (refreshedToken && refreshedToken !== token) {
      const retryHeaders = new Headers(init.headers);
      const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
      if (init.body && !isForm && !retryHeaders.has("Content-Type")) {
        retryHeaders.set("Content-Type", "application/json");
      }
      retryHeaders.set("Authorization", `Bearer ${refreshedToken}`);
      response = await fetch(buildLiveApiUrl(path), {
        ...init,
        headers: retryHeaders,
      });
    }
  }

  if (!response.ok) {
    throw await extractResponseError(response);
  }
  return response;
}

function inferFilenameFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("webm")) return "voice-turn.webm";
  if (lower.includes("mp4") || lower.includes("m4a") || lower.includes("aac")) {
    return "voice-turn.mp4";
  }
  if (lower.includes("ogg") || lower.includes("opus")) return "voice-turn.ogg";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "voice-turn.mp3";
  return "voice-turn.wav";
}

export function splitSpeechTextChunks(text: string, maxChunkChars = 420): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChunkChars) return [cleaned];

  const sentenceTokens = cleaned.split(/(?<=[.!?।॥\n])\s+/u).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentenceTokens) {
    if (sentence.length > maxChunkChars) {
      if (current) {
        chunks.push(current.trim());
        current = "";
      }
      for (let idx = 0; idx < sentence.length; idx += maxChunkChars) {
        chunks.push(sentence.slice(idx, idx + maxChunkChars).trim());
      }
      continue;
    }
    const next = current ? `${current} ${sentence}` : sentence;
    if (next.length > maxChunkChars) {
      if (current) chunks.push(current.trim());
      current = sentence;
    } else {
      current = next;
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

export async function fetchVoiceCapabilities(
  locale?: SupportedLocale,
  signal?: AbortSignal,
): Promise<VoiceGatewayCapabilities> {
  const query = locale ? `?locale=${encodeURIComponent(locale)}` : "";
  const response = await fetchWithBearerRetry(`/api/v1/ai/voice/capabilities${query}`, {
    method: "POST",
    headers: { Accept: "application/json" },
    signal,
  });
  const data = (await response.json()) as Record<string, unknown>;
  return {
    browserAiVoiceEnabled: Boolean(data.browser_ai_voice_enabled),
    telephonyPstnEnabled: Boolean(data.telephony_pstn_enabled),
    sttAvailable: Boolean(data.stt_available),
    ttsAvailable: Boolean(data.tts_available),
    primarySttProvider: String(data.primary_stt_provider ?? "sarvam"),
    primaryTtsProvider: String(data.primary_tts_provider ?? "sarvam"),
    fallbackSttProvider: String(data.fallback_stt_provider ?? "gemini"),
    fallbackTtsProvider: String(data.fallback_tts_provider ?? "gemini"),
    supportedLocales: (Array.isArray(data.supported_locales)
      ? data.supported_locales
      : ["en"]) as SupportedLocale[],
    localeBcp47Map: (data.locale_bcp47_map ?? {}) as Record<SupportedLocale, string>,
    requiredConsent: String(data.required_consent ?? "ai_advisory"),
    aiAdvisoryConsentGranted: Boolean(data.ai_advisory_consent_granted),
    providerReadiness: (data.provider_readiness ?? {}) as Record<string, boolean>,
    limitations: Array.isArray(data.limitations) ? data.limitations.map(String) : [],
  };
}

export async function transcribeVoiceAudio(input: {
  audioBlob: Blob;
  expectedLocale?: SupportedLocale;
  autoDetect?: boolean;
  filename?: string;
  signal?: AbortSignal;
}): Promise<VoiceTranscribeResult> {
  const formData = new FormData();
  const chosenFilename =
    input.filename ?? inferFilenameFromMime(input.audioBlob.type || "audio/webm");
  formData.append("audio", input.audioBlob, chosenFilename);
  if (input.expectedLocale) {
    formData.append("expected_locale", input.expectedLocale);
  }
  formData.append("auto_detect", String(input.autoDetect ?? true));

  const response = await fetchWithBearerRetry("/api/v1/ai/voice/transcribe", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
    signal: input.signal,
  });

  const raw = (await response.json()) as Record<string, unknown>;
  const conf =
    typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
      ? raw.confidence
      : null;

  return {
    transcript: String(raw.transcript ?? ""),
    detectedLocale: String(raw.detected_locale ?? input.expectedLocale ?? "en") as SupportedLocale,
    expectedLocale: raw.expected_locale
      ? (String(raw.expected_locale) as SupportedLocale)
      : null,
    confidence: conf,
    scriptLocale: raw.script_locale
      ? (String(raw.script_locale) as SupportedLocale)
      : null,
    providerUsed: String(raw.provider_used ?? "unknown"),
    modelUsed: String(raw.model_used ?? "unknown"),
    processingLatencyMs: Number(raw.processing_latency_ms ?? 0),
    languageSwitched: Boolean(raw.language_switched),
    fallbackUsed: Boolean(raw.fallback_used),
  };
}

export async function synthesizeVoiceSpeech(input: {
  text: string;
  locale: SupportedLocale;
  voiceId?: string;
  signal?: AbortSignal;
}): Promise<VoiceSynthesisResult> {
  const response = await fetchWithBearerRetry("/api/v1/ai/voice/synthesize", {
    method: "POST",
    headers: {
      Accept: "audio/wav, application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: input.text,
      locale: input.locale,
      ...(input.voiceId ? { voice_id: input.voiceId } : {}),
    }),
    signal: input.signal,
  });

  const audioBlob = await response.blob();
  const latencyHeader = Number(response.headers.get("X-Voice-Latency-Ms") ?? "0");
  const sampleHeader = response.headers.get("X-Voice-Sample-Rate");
  const parsedSample = sampleHeader ? Number.parseInt(sampleHeader, 10) : Number.NaN;

  return {
    audioBlob,
    providerUsed: response.headers.get("X-Voice-Provider") ?? "sarvam",
    modelUsed: response.headers.get("X-Voice-Model") ?? "bulbul:v3",
    locale: (response.headers.get("X-Voice-Locale") ?? input.locale) as SupportedLocale,
    voiceId: response.headers.get("X-Voice-Id") ?? "shubh",
    latencyMs: Number.isFinite(latencyHeader) ? latencyHeader : 0,
    fallbackUsed: response.headers.get("X-Voice-Fallback-Used") === "true",
    sampleRate: Number.isFinite(parsedSample) ? parsedSample : null,
  };
}

export async function submitLiveAdvisorTurn(input: {
  message: string;
  locale: SupportedLocale;
  inputMode: VoiceTurnInputMode;
  autoDetectLanguage?: boolean;
  detectedSpeechLocale?: SupportedLocale;
  sttConfidence?: number | null;
  scope: "customer_advisor" | "policylens";
  policyDocumentId?: string | null;
  secondaryPolicyDocumentId?: string | null;
  conversationId?: string | null;
  signal?: AbortSignal;
}): Promise<LiveAdvisorTurnResponse> {
  const response = await fetchWithBearerRetry("/api/v1/ai/advisor/turn", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: input.message,
      locale: input.locale,
      input_mode: input.inputMode,
      auto_detect_language: input.autoDetectLanguage ?? true,
      ...(input.detectedSpeechLocale
        ? { detected_speech_locale: input.detectedSpeechLocale }
        : {}),
      ...(typeof input.sttConfidence === "number"
        ? { stt_confidence: input.sttConfidence }
        : {}),
      scope: input.scope,
      ...(input.policyDocumentId ? { policy_document_id: input.policyDocumentId } : {}),
      ...(input.secondaryPolicyDocumentId
        ? { secondary_policy_document_id: input.secondaryPolicyDocumentId }
        : {}),
      ...(input.conversationId ? { conversation_id: input.conversationId } : {}),
    }),
    signal: input.signal,
  });

  const raw = (await response.json()) as Record<string, unknown>;
  return {
    conversationId: String(raw.conversation_id ?? ""),
    checkpointId: String(raw.checkpoint_id ?? ""),
    scope: (raw.scope === "policylens" ? "policylens" : "customer_advisor"),
    locale: String(raw.locale ?? input.locale) as SupportedLocale,
    responseLocale: String(raw.response_locale ?? raw.locale ?? input.locale) as SupportedLocale,
    languageSwitched: Boolean(raw.language_switched),
    inputMode: raw.input_mode === "voice" ? "voice" : "text",
    selectedSpecialist: String(raw.selected_specialist ?? "customer_supervisor"),
    toolName: String(raw.tool_name ?? "customer_supervisor"),
    providerUsed: String(raw.provider_used ?? "langgraph"),
    requiresHumanReview: Boolean(raw.requires_human_review),
    assistantReply: String(raw.assistant_reply ?? ""),
    mlIntent: raw.ml_intent ? String(raw.ml_intent) : null,
    retrievalMethod: raw.retrieval_method ? String(raw.retrieval_method) : null,
    retrievedChunkCount: Number(raw.retrieved_chunk_count ?? 0),
  };
}

export async function extractLiveOnboardingVoiceTurn(input: {
  transcript: string;
  locale: SupportedLocale;
  inputMode?: VoiceTurnInputMode;
  autoDetectLanguage?: boolean;
  detectedSpeechLocale?: SupportedLocale;
  sttConfidence?: number | null;
  activeCategory: "personal" | "family" | "responsibilities" | "protection";
  existingRecord: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<OnboardingVoiceExtractResponse> {
  const response = await fetchWithBearerRetry("/api/v1/ai/onboarding/extract-turn", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transcript: input.transcript,
      locale: input.locale,
      input_mode: input.inputMode ?? "voice",
      auto_detect_language: input.autoDetectLanguage ?? true,
      ...(input.detectedSpeechLocale
        ? { detected_speech_locale: input.detectedSpeechLocale }
        : {}),
      ...(typeof input.sttConfidence === "number"
        ? { stt_confidence: input.sttConfidence }
        : {}),
      active_category: input.activeCategory,
      existing_record: input.existingRecord,
    }),
    signal: input.signal,
  });

  const raw = (await response.json()) as Record<string, unknown>;
  const rawCandidates = Array.isArray(raw.candidates) ? raw.candidates : [];
  const candidates: OnboardingVoiceExtractCandidate[] = rawCandidates.map((item) => {
    const row = item as Record<string, unknown>;
    return {
      category: String(row.category ?? input.activeCategory) as OnboardingVoiceExtractCandidate["category"],
      fieldKey: String(row.field_key ?? ""),
      fieldLabel: String(row.field_label ?? ""),
      value: (row.value as string | number | boolean | null) ?? null,
      status: (row.status === "zero" || row.status === "unknown" ? row.status : "known"),
      extractedDisplay: String(row.extracted_display ?? ""),
      confidence: (row.confidence === "high" || row.confidence === "needs_clarification"
        ? row.confidence
        : "medium"),
      conflictsWithManual: Boolean(row.conflicts_with_manual),
      existingManualDisplay: row.existing_manual_display
        ? String(row.existing_manual_display)
        : null,
    };
  });

  const resolvedLocale = String(raw.response_locale ?? raw.locale ?? input.locale) as SupportedLocale;
  return {
    locale: resolvedLocale,
    responseLocale: resolvedLocale,
    languageSwitched: Boolean(raw.language_switched),
    activeCategory: String(
      raw.active_category ?? input.activeCategory,
    ) as OnboardingVoiceExtractResponse["activeCategory"],
    providerUsed: String(raw.provider_used ?? "heuristic"),
    requiresExplicitConfirmation: Boolean(raw.requires_explicit_confirmation ?? true),
    candidates,
    missingCoreFields: Array.isArray(raw.missing_core_fields)
      ? raw.missing_core_fields.map(String)
      : [],
    assistantReply: String(raw.assistant_reply ?? ""),
  };
}

export async function submitLiveAdvisorPortalTurn(input: {
  prompt: string;
  locale: SupportedLocale;
  inputMode: VoiceTurnInputMode;
  autoDetectLanguage?: boolean;
  detectedSpeechLocale?: SupportedLocale;
  sttConfidence?: number | null;
  appointmentId?: string | null;
  signal?: AbortSignal;
}): Promise<AdvisorPortalVoiceTurnResponse> {
  const response = await fetchWithBearerRetry("/api/v1/ai/advisor-portal/turn", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: input.prompt,
      locale: input.locale,
      input_mode: input.inputMode,
      auto_detect_language: input.autoDetectLanguage ?? true,
      ...(input.detectedSpeechLocale
        ? { detected_speech_locale: input.detectedSpeechLocale }
        : {}),
      ...(typeof input.sttConfidence === "number"
        ? { stt_confidence: input.sttConfidence }
        : {}),
      ...(input.appointmentId ? { appointment_id: input.appointmentId } : {}),
    }),
    signal: input.signal,
  });

  const raw = (await response.json()) as Record<string, unknown>;
  const resolvedLocale = String(raw.response_locale ?? raw.locale ?? input.locale) as SupportedLocale;
  return {
    scopedAppointmentId: String(raw.scoped_appointment_id ?? ""),
    locale: resolvedLocale,
    responseLocale: resolvedLocale,
    languageSwitched: Boolean(raw.language_switched),
    inputMode: raw.input_mode === "voice" ? "voice" : "text",
    providerUsed: String(raw.provider_used ?? "deterministic_advisor_prep"),
    isolationVerified: Boolean(raw.isolation_verified ?? true),
    assistantReply: String(raw.assistant_reply ?? ""),
  };
}

export async function syncCustomerLocalePreference(
  preferredLocale: SupportedLocale,
  themePreference?: "light" | "dark" | "system",
): Promise<{ status: string; preferredLocale: SupportedLocale; updatedAt: string } | null> {
  const token = await getBrowserAccessToken();
  if (!token) {
    return null;
  }
  const response = await fetchWithBearerRetry("/api/v1/customer/preferences", {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      preferredLocale,
      ...(themePreference ? { themePreference } : {}),
    }),
  });
  return (await response.json()) as {
    status: string;
    preferredLocale: SupportedLocale;
    updatedAt: string;
  };
}
