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

export type AdminInsurerCategory =
  | "india_readiness_slot"
  | "synthetic_demo_insurer"
  | "official_indian_insurer";

export interface AdminInsurerRecord {
  insurerId: string;
  displayName: string;
  legalName?: string | null;
  brandName?: string | null;
  category: AdminInsurerCategory;
  regulatoryRef: string;
  readinessState:
    | "pending_stage_4_partner_agreement"
    | "synthetic_preview_active"
    | "on_hold"
    | "live_active"
    | "verified_live";
  maintenanceHold: boolean;
  supportedCategories: string[];
  freshnessNote: string;
  websiteUrl?: string | null;
  companyDescription?: string | null;
  verifiedAt?: string | null;
  dataOrigin: DataOrigin;
}

export type AdminPublicationState =
  | "draft"
  | "under_review"
  | "published_demo"
  | "published_live"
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

export interface AdminExtractionEvidenceItem {
  id: string;
  fieldKey: string;
  extractedValueText: string | null;
  sourceUrl: string;
  documentName: string;
  pageNumber: number | null;
  sectionRef: string | null;
  supportingText: string | null;
  extractionMethod: string;
  confidence: number;
  verificationStatus: "pending_review" | "verified" | "rejected" | "conflicting" | "unknown";
  reviewerNote: string | null;
  verifiedAt: string | null;
}

export interface AdminIngestionJobItem {
  jobId: string;
  sourceTitle: string;
  sourceUrl?: string;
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
  freshnessStatus: "synthetic_baseline" | "stale_review_needed" | "pending_stage_4_worker" | "fresh";
  errorDetail: string | null;
  detectedUin?: string | null;
  archivedDocumentPath?: string | null;
  archivedPdfUrls?: string[];
  duplicateOfProductId?: string | null;
  conflictNotes?: string | null;
  pendingEvidenceCount?: number;
  verifiedEvidenceCount?: number;
  rejectedEvidenceCount?: number;
  unknownEvidenceCount?: number;
  reviewDisposition?: string | null;
  updatedAt: string;
  dataOrigin: DataOrigin;
}

export interface ZeroGpuQuotaTelemetry {
  dailyLimitSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  exhausted: boolean;
  resetAt: string | null;
  lastExhaustedReason: string | null;
}

export interface AdminModelOpsEntry extends ModelHealthEntry {
  shortName: string;
  revisionPin: string;
  licenseName: string;
  fineTuningPriority: string;
  datasetProvenanceStatus: "synthetic_pipeline_only" | "labelled_dataset_pending" | "synthetic_domain_curated_only";
  evalSliceReadiness: Record<SupportedLocale, "not_evaluated" | "synthetic_smoke">;
  rollbackGateReady: boolean;
  evalSummary?: string | null;
  workerReachable?: boolean;
  residentInMemory?: boolean;
  computeTier?: "cpu" | "zero_gpu";
  runtimeProvider?: string;
  checkpointProvenance?: string | null;
  lastHealthcheckAt?: string | null;
  lastInferenceAt?: string | null;
  lastLatencyMs?: number | null;
  lastError?: string | null;
  zerogpuQuota?: ZeroGpuQuotaTelemetry | null;
}

export interface AdminSpecialistRuntimeItem {
  node: string;
  scope: string;
  runtimeStatus: string;
  liveDependency: string;
}

export interface AdminServiceIntegrationNode {
  serviceId: string;
  name: string;
  layer: "frontend" | "backend" | "database" | "ai_ml" | "automation_voice";
  readinessState:
    | "verified_live"
    | "local_preview_mock"
    | "not_connected"
    | "pending_compliance_verification";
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
  channel: "in_app" | "email" | "sms" | "whatsapp" | "google_calendar";
  templateKey: string;
  recipientAlias: string;
  deliveryState:
    | "pending"
    | "processing"
    | "dispatched"
    | "dead_letter"
    | "deferred_quiet_hours"
    | "local_preview_held"
    | "provider_locked_stage_9";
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
    | "model_registry"
    | "rbac_change"
    | "platform_config"
    | "consent_policy";
  actionLabel: string;
  targetResourceId: string;
  reason: string;
  confirmationVerified: boolean;
  persistenceScope: "live_postgresql_worm_audit" | "local_preview_session_only";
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

export interface AdminPrivacyRequestItem {
  requestId: string;
  requestCode: string;
  requestType: string;
  status: string;
  reason: string;
  createdAt: string;
}

export interface AdminChannelReadinessEntry {
  enabled?: boolean;
  locked?: boolean;
  blocker?: string;
  scope?: string;
  from_address?: string;
}
