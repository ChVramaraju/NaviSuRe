import type {
  ConsentPurpose,
  DataOrigin,
  PolicyClaimVerification,
  PolicyLensDocumentAnalysis,
} from "@navisure/shared-types";

export type PolicyLensTrustLayer =
  | "verbatim_evidence"
  | "ai_explanation"
  | "observation_or_conflict"
  | "missing_or_unsupported";

export interface PolicyLensConsentGuardSummary {
  documentIntelligenceGranted: boolean;
  aiAdvisoryGranted: boolean;
  uploadAndExtractionAllowed: boolean;
  aiSummariesAndClaimChecksAllowed: boolean;
  missingPurposes: ConsentPurpose[];
  blockedReasons: string[];
}

export interface PolicyUploadJob {
  jobId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  stage:
    | "idle"
    | "queued"
    | "extracting"
    | "layout_analyzing"
    | "completed"
    | "failed"
    | "requires_review";
  analysisId?: string;
  failureReason?: string;
  isLocalPreviewSimulation: boolean;
  startedAt: string;
  updatedAt: string;
}

export interface PolicyComparisonRow {
  dimension:
    | "benefit_clauses"
    | "exclusions_and_waiting_periods"
    | "conditions_and_surrender"
    | "conflicts_detected"
    | "missing_information"
    | "extraction_confidence";
  label: string;
  leftValue: string;
  rightValue: string;
  leftLayer: PolicyLensTrustLayer;
  rightLayer: PolicyLensTrustLayer;
  hasMaterialDifference: boolean;
}

export interface PolicyComparisonMatrix {
  leftAnalysisId: string;
  rightAnalysisId: string;
  leftFileName: string;
  rightFileName: string;
  rows: PolicyComparisonRow[];
  caveatBanner: string;
  dataOrigin: DataOrigin;
}

export interface PolicyHumanReviewReceipt {
  ticketId: string;
  analysisId: string;
  reason: string;
  status: "queued_local_preview" | "submitted_live";
  submittedAt: string;
  message: string;
}

export type PolicyLensCapabilityKey =
  | "catalog"
  | "upload"
  | "analysis"
  | "claimVerify"
  | "compare"
  | "humanReview";

export interface PolicyLensCapabilityFeedback {
  status: "idle" | "loading" | "success" | "error" | "consent_paused";
  mode: "idle" | "local_preview_only" | "live_verified" | "failed" | "consent_paused";
  message: string | null;
}

export type { PolicyClaimVerification, PolicyLensDocumentAnalysis };
