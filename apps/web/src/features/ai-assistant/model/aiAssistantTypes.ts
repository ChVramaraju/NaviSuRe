import type { SupportedLocale } from "@navisure/shared-config";
import type { PolicyLensDocumentAnalysis } from "@navisure/shared-types";

export type AssistantPersonaId = "navisure_ai" | "policylens_ai";

export type VoiceOrbState =
  | "idle"
  | "listening"
  | "transcribing"
  | "processing"
  | "generating"
  | "speaking"
  | "interrupted"
  | "error"
  | "unavailable";

export type MicrophonePermissionState = "prompt" | "granted" | "denied" | "unsupported";

export type AssistantActionType =
  | "open_dossier"
  | "shortlist_plan"
  | "remove_shortlist"
  | "open_compare"
  | "open_policylens"
  | "jump_to_clause";

export interface AssistantActionChip {
  actionId: string;
  label: string;
  type: AssistantActionType;
  productId?: string;
  analysisId?: string;
  sectionIndex?: number;
  pageNumber?: number;
}

export interface AssistantEvidenceQuote {
  sectionName: string;
  quote: string;
  pageNumber?: number;
  sectionRef?: string;
  sectionIndex: number;
}

export interface AssistantEvidenceBreakdown {
  verdictLabel?: "Supported" | "Contradicted" | "Unknown / Requires Review";
  verbatimQuotes: AssistantEvidenceQuote[];
  aiExplanationNote: string;
  observationsOrConflicts: string[];
  missingOrUnsupported: string[];
}

export interface AssistantConversationMessage {
  messageId: string;
  role: "user" | "assistant" | "system_notice";
  content: string;
  createdAt: string;
  inputMode: "text" | "voice";
  responseLocale?: SupportedLocale;
  dataOrigin: "simulated_local_preview" | "live_verified_llm";
  evidence?: AssistantEvidenceBreakdown;
  actions?: AssistantActionChip[];
}

export interface VoiceCapabilityReport {
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  productionVoiceConnected: boolean;
  statusMessage: string;
}

export interface PolicyLensAssistantContextInput {
  activeDocument: PolicyLensDocumentAnalysis | null;
  secondaryDocument?: PolicyLensDocumentAnalysis | null;
}

export type VoiceTurnInputMode = "text" | "voice";

export type VoiceClientErrorCode =
  | "PERMISSION_DENIED"
  | "MIC_UNAVAILABLE"
  | "CONSENT_REQUIRED"
  | "UNAUTHORIZED"
  | "UNSUPPORTED_AUDIO"
  | "AUDIO_TOO_LARGE"
  | "RATE_LIMITED"
  | "PROVIDER_UNAVAILABLE"
  | "ABORTED"
  | "UNKNOWN_ERROR";

export interface VoiceDetectedLocaleNotice {
  detectedLocale: import("@navisure/shared-config").SupportedLocale;
  previousLocale: import("@navisure/shared-config").SupportedLocale;
  transcript: string;
}

export interface OnboardingVoiceExtractCandidate {
  category: "personal" | "family" | "responsibilities" | "protection";
  fieldKey: string;
  fieldLabel: string;
  value: string | number | boolean | null;
  status: "known" | "zero" | "unknown";
  extractedDisplay: string;
  confidence: "high" | "medium" | "needs_clarification";
  conflictsWithManual: boolean;
  existingManualDisplay: string | null;
}

export interface OnboardingVoiceExtractResponse {
  locale: import("@navisure/shared-config").SupportedLocale;
  responseLocale?: import("@navisure/shared-config").SupportedLocale;
  languageSwitched?: boolean;
  activeCategory: "personal" | "family" | "responsibilities" | "protection";
  providerUsed: string;
  requiresExplicitConfirmation: boolean;
  candidates: OnboardingVoiceExtractCandidate[];
  missingCoreFields: string[];
  assistantReply: string;
}

export interface AdvisorPortalVoiceTurnResponse {
  scopedAppointmentId: string;
  locale: import("@navisure/shared-config").SupportedLocale;
  responseLocale?: import("@navisure/shared-config").SupportedLocale;
  languageSwitched?: boolean;
  inputMode: VoiceTurnInputMode;
  providerUsed: string;
  isolationVerified: boolean;
  assistantReply: string;
}
