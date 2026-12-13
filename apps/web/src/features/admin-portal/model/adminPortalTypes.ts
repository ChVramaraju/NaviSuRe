import type { AppRole, SupportedLocale } from "@navisure/shared-config";
import type {
  AdvisorDirectoryEntry,
  ConsentPurpose,
  DataOrigin,
  InsuranceProduct,
  ModelHealthEntry,
} from "@navisure/shared-types";

export type AdminPersonaPreviewMode =
  | "platform_admin"
  | "ops_reviewer"
  | "unauthorized_advisor"
  | "unauthorized_customer";

export type AdminPortalAccessDecision =
  | { allowed: true; mode: "mock" | "live"; actorId: string; actorName: string; role: "admin" | "ops" }
  | { allowed: false; status: 401 | 403; reason: string; blockedRole: AppRole | "anonymous" };

export type AdminProvenanceTier =
  | "officially_verified"
  | "insurer_provided"
  | "document_extracted"
  | "indicative"
  | "unknown_not_verified"
  | "synthetic_demo";

export type AdminAdvisorLifecycleStage =
  | "draft"
  | "pending_admin_review"
  | "verified"
  | "rejected"
  | "suspended";

export interface AdminAdvisorRecord extends AdvisorDirectoryEntry {
  cityRegion: string;
  contactEmail: string;
  credentialReference: string;
  submittedAt: string;
  guidanceApproach: string;
  syntheticBio: string;
  verificationStage: AdminAdvisorLifecycleStage;
  checklistReviewed: boolean;
  lastDecisionReason: string | null;
  openSlotCount: number;
  bookedSlotCount: number;
}

export interface AdminCustomerScrubbedSummary {
  customerId: string;
  maskedAlias: string;
  cityBand: string;
  onboardingStatus: "complete" | "in_progress" | "not_started";
  completionPercent: number;
  grantedConsentCount: number;
  hasCalculationRun: boolean;
  hasBookedAppointment: boolean;
  supportNoteStatus: "none" | "open_triage" | "resolved";
  dataOrigin: DataOrigin;
}

export type AdminInsurerCategory = "india_readiness_slot" | "synthetic_demo_insurer";

export interface AdminInsurerRecord {
  insurerId: string;
  displayName: string;
  category: AdminInsurerCategory;
  regulatoryRef: string;
  readinessState: "pending_stage_4_partner_agreement" | "synthetic_preview_active" | "on_hold";
  maintenanceHold: boolean;
  supportedCategories: string[];
  freshnessNote: string;
  dataOrigin: DataOrigin;
}

export type AdminPublicationState =
  | "draft"
  | "under_review"
  | "published_demo"
  | "unpublished";

export interface AdminManagedProduct extends InsuranceProduct {
  provenanceTier: AdminProvenanceTier;
  publicationState: AdminPublicationState;
  lastAuditedAt: string;
}

export interface AdminEligibilityRule {
  ruleId: string;
  name: string;
  fieldKey: string;
  operator: "between" | "gte" | "lte" | "in";
  thresholdSummary: string;
  minEntryAge: number;
  maxEntryAge: number;
  minMonthlyIncomeInr: number;
  hardFilterPriority: number;
  active: boolean;
  version: string;
  lastModifiedBy: string;
  lastModifiedAt: string;
}

export interface AdminAppointmentOversightItem {
  appointmentId: string;
  customerAlias: string;
  advisorId: string;
  advisorName: string;
  startsAt: string;
  endsAt: string;
  status: "requested" | "confirmed" | "rescheduled" | "cancelled" | "completed";
  conflictState: "none" | "conflict_409_detected" | "advisor_suspended_reassign_needed";
  lastEventSummary: string;
  dataOrigin: DataOrigin;
}

export interface AdminPolicyLensHumanReviewItem {
  reviewId: string;
  analysisId: string;
  documentLabel: string;
  claimText: string;
  citedSection: string;
  verdict: "supported" | "contradicted" | "unknown_requires_review";
  disposition: "pending_review" | "confirmed_unknown" | "escalated_insurer_check" | "resolved";
  reviewerNote: string;
  dataOrigin: DataOrigin;
}

export interface AdminRecommendationAuditItem {
  auditRunId: string;
  customerAlias: string;
  outcomeState: "matched" | "no_match" | "insufficient_information" | "challenged";
  hardFiltersPassedCount: number;
  hardFiltersFailedCount: number;
  challengeReason: string;
  disposition: "open_challenge" | "confirmed_deterministic" | "rule_review_escalated";
  reviewerNote: string;
  dataOrigin: DataOrigin;
}

export interface AdminFeedbackItem {
  feedbackId: string;
  sourcePortal: "customer" | "advisor";
  senderAlias: string;
  category: "ux" | "suitability_clarity" | "scheduling" | "language_parity";
  summary: string;
  status: "new" | "acknowledged" | "resolved";
  triageNote: string;
  createdAt: string;
  dataOrigin: DataOrigin;
}

export interface AdminIngestionJobItem {
  jobId: string;
  sourceTitle: string;
  insurerName: string;
  pipelineStage:
    | "authorized_fetch"
    | "file_validation"
    | "ocr_extraction"
    | "layout_detection"
    | "chunking"
    | "embeddings"
    | "completed"
    | "failed"
    | "requires_review";
  parserVersion: string;
  checksum: string;
  freshnessStatus: "synthetic_baseline" | "stale_review_needed" | "pending_stage_4_worker";
  errorDetail: string | null;
  updatedAt: string;
  dataOrigin: DataOrigin;
}

export interface AdminModelOpsEntry extends ModelHealthEntry {
  shortName: string;
  revisionPin: string;
  licenseName: string;
  fineTuningPriority: string;
  datasetProvenanceStatus: "synthetic_pipeline_only" | "labelled_dataset_pending";
  evalSliceReadiness: Record<SupportedLocale, "not_evaluated" | "synthetic_smoke">;
  rollbackGateReady: boolean;
}

export interface AdminServiceIntegrationNode {
  serviceId: string;
  name: string;
  layer: "frontend" | "backend" | "database" | "ai_ml" | "automation_voice";
  readinessState: "local_preview_mock" | "not_connected" | "pending_compliance_verification";
  detail: string;
  stageOwner: string;
}

export interface AdminConsentTemplateItem {
  purpose: ConsentPurpose;
  policyVersion: string;
  requiredExplicitGrant: boolean;
  syntheticGrantPercent: number;
  dpdpSummary: string;
}

export interface AdminOutboxQueueItem {
  outboxId: string;
  channel: "in_app" | "email" | "sms" | "whatsapp";
  templateKey: string;
  recipientAlias: string;
  deliveryState: "local_preview_held" | "provider_locked_stage_9";
  createdAt: string;
}

export interface AdminAuditLogEntry {
  auditId: string;
  timestamp: string;
  actorRole: "admin" | "ops";
  actorId: string;
  actorName: string;
  category:
    | "advisor_verification"
    | "catalog_publication"
    | "eligibility_rule"
    | "appointment_mediation"
    | "recommendation_audit"
    | "ingestion_job"
    | "rbac_change"
    | "platform_config"
    | "consent_policy";
  actionLabel: string;
  targetResourceId: string;
  reason: string;
  confirmationVerified: boolean;
  persistenceScope: "local_preview_session_only";
}

export interface AdminRbacOperatorAccount {
  operatorId: string;
  displayName: string;
  email: string;
  role: "admin" | "ops";
  isActive: boolean;
  lastActiveAt: string;
}

export interface AdminGlobalPlatformConfig {
  serviceModeLabel: "Local Preview (Mock Adapter)" | "Live Production";
  voiceCallingLocked: boolean;
  whatsappOtpAndAlertsLocked: boolean;
  mlRankingBypassDisabled: true;
  maintenanceBannerEnabled: boolean;
  maintenanceBannerMessage: string;
  weeklyNotificationCap: number;
}
