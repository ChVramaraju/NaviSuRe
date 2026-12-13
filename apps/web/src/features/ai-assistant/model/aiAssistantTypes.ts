import type { PolicyLensDocumentAnalysis } from "@navisure/shared-types";

export type AssistantPersonaId = "navisure_ai" | "policylens_ai";

export type VoiceOrbState =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "interrupted"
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
