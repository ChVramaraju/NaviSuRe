import type { SupportedLocale } from "@navisure/shared-config";
import type {
  AdvisorDirectoryEntry,
  AvailabilitySlot,
  DataOrigin,
} from "@navisure/shared-types";
import type {
  AdvisorConnectionStatus,
  AdvisorSharingPreference,
  AppointmentMeetingMode,
  CustomerAppointmentItem,
} from "@/features/advisor-connection/model/advisorConnectionTypes";

export type AdvisorPersonaPreviewMode =
  | "verified_advisor"
  | "pending_advisor"
  | "unauthorized_customer";

export type AdvisorVerificationStage =
  | "draft"
  | "pending_admin_review"
  | "verified"
  | "rejected"
  | "suspended";

export type AdvisorPortalAccessDecision =
  | { allowed: true; mode: "mock" | "live"; advisorId: string; role: "advisor" | "admin" }
  | { allowed: false; status: 401 | 403; reason: string };

/**
 * Strictly filtered customer brief exposed inside the Advisor Portal.
 * Every financial, horizon, and shortlist field is gated independently by the
 * customer's `AdvisorSharingPreference` and active advisor relationship.
 * Raw onboarding Categories A-D, PolicyLens PDFs/OCRs, and customer AI logs
 * are intentionally absent by contract.
 */
export interface AdvisorConsentedCustomerBrief {
  appointmentId: string;
  customerId: string;
  customerDisplayName: string;
  advisorId: string;
  scheduledStartsAt: string;
  scheduledEndsAt: string;
  topic: string;
  preferredLanguage: string;
  meetingMode: AppointmentMeetingMode;
  customerNotes: string;
  sharingPreferences: AdvisorSharingPreference;
  sharedFinancialGapSummary: string | null;
  financialGapAccessStatus: "shared" | "redacted_by_customer";
  sharedHorizonAndDependents: string | null;
  horizonAccessStatus: "shared" | "redacted_by_customer";
  sharedShortlistedPlanNames: string[];
  shortlistAccessStatus: "shared" | "redacted_by_customer";
  policyLensAccessStatus: "isolated_pending_stage_4_6_rbac";
  rawAiHistoryAccessStatus: "private_to_customer";
  projectedAt: string;
  sourceOrigin: "synthetic_advisor_fixture" | "customer_session_projection" | "live_verified_api";
}

export type AdvisorConsultationOutcome =
  | "guidance_completed"
  | "follow_up_needed"
  | "refer_to_needs_recheck"
  | "policy_review_pending";

export interface AdvisorFollowUpRecord {
  followUpId: string;
  appointmentId: string;
  customerId: string;
  customerDisplayName: string;
  advisorId: string;
  dueAt: string;
  priority: "high" | "medium" | "low";
  status: "open" | "completed";
  consultationOutcome: AdvisorConsultationOutcome;
  summaryText: string;
  recommendedCustomerAction: string;
  customNextStep?: string;
  privateInternalNote: string;
  customerVisibleDraft: string;
  shareFollowUpWithCustomer: boolean;
  deliveryStatus: "private_note_only" | "draft_not_sent_local_preview" | "queued_live_outbox";
  createdAt: string;
  updatedAt: string;
}

export interface AdvisorAppointmentViewItem extends CustomerAppointmentItem {
  customerDisplayName: string;
  relationshipStage:
    | "new_enquiry"
    | "awaiting_advisor_review"
    | "active_relationship"
    | "completed_relationship"
    | "closed_declined";
  suggestedAlternativeSlotId?: string;
  suggestedAlternativeLabel?: string;
  declineOrCancelReason?: string;
  clarificationPrompt?: string;
  lastEventSummary: string;
  fromCustomerSession: boolean;
}

export interface AdvisorCommunicationEntry {
  communicationId: string;
  appointmentId: string;
  customerId: string;
  customerDisplayName: string;
  advisorId: string;
  channel: "in_app_note" | "email" | "sms" | "whatsapp";
  direction: "advisor_to_customer" | "system_notice";
  subject: string;
  bodyPreview: string;
  deliveryState:
    | "local_preview_draft_only"
    | "provider_unavailable_pending_stage_9"
    | "logged_session_note";
  createdAt: string;
}

export interface AdvisorApplicationAssistanceItem {
  assistanceId: string;
  customerDisplayName: string;
  advisorId: string;
  productName: string;
  insurerName: string;
  stageLabel:
    | "Needs Recheck Suggested"
    | "Product Trade-Off Walkthrough"
    | "Insurer Form Checklist Pending"
    | "Customer Decision Paused";
  nextStep: string;
  pendingInformation: string;
  updatedAt: string;
  dataOrigin: DataOrigin;
}

export interface AdvisorNotificationItem {
  notificationId: string;
  advisorId: string;
  category:
    | "enquiry"
    | "appointment"
    | "conflict_409"
    | "follow_up"
    | "verification"
    | "system";
  title: string;
  detail: string;
  deepLinkHref: string;
  read: boolean;
  createdAt: string;
}

export interface AdvisorOnboardingDraft {
  fullName: string;
  contactEmail: string;
  cityRegion: string;
  yearsExperience: number;
  credentialReference: string;
  credentialDisclaimerAcknowledged: boolean;
  specializations: string[];
  languages: SupportedLocale[];
  professionalBio: string;
  guidanceApproach: string;
  verificationStage: AdvisorVerificationStage;
  submittedAt: string | null;
}

export interface AdvisorPortalProfile extends AdvisorDirectoryEntry {
  contactEmail: string;
  cityRegion: string;
  guidanceApproach: string;
  syntheticBio: string;
  credentialReference: string;
  verificationStage: AdvisorVerificationStage;
  availabilitySummaryNote: string;
}

export type AdvisorAiDataOrigin =
  | "simulated_local_preview"
  | "live_verified_llm"
  | "deterministic_grounded_fallback"
  | "guardrail"
  | "unknown_provider";

export interface AdvisorAiMessage {
  messageId: string;
  role: "user" | "assistant";
  content: string;
  scopedAppointmentId: string | null;
  createdAt: string;
  inputMode: "text" | "voice";
  dataOrigin: AdvisorAiDataOrigin;
}

export interface AdvisorVoiceSessionLog {
  sessionId: string;
  transcript: string;
  assistantSummary: string;
  scopedCustomerLabel: string | null;
  startedAt: string;
  mode: "browser_web_speech_preview" | "text_fallback_preview";
}

export type AdvisorSlotStatus = "open" | "booked";

export type { AdvisorConnectionStatus, AdvisorSharingPreference, AvailabilitySlot };
