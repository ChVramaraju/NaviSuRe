import type {
  ConsentPurpose,
  DataOrigin,
  EligibilityFilterDecision,
  EvidenceSourceMetadata,
  InsuranceProduct,
  RecommendationOutcomeState,
} from "@navisure/shared-types";

export type DiscoveryAccessMode = "anonymous_public" | "authenticated_customer";

export type CatalogEligibilityVerdict =
  | "eligible_and_suitable"
  | "filtered_out"
  | "insufficient_information";

export type CatalogSortOption =
  | "featured_order"
  | "premium_asc"
  | "premium_desc"
  | "cover_desc"
  | "suitability_rank";

export type AttributeProvenanceLevel =
  | "officially_verified"
  | "insurer_provided"
  | "document_extracted"
  | "indicative"
  | "unknown_not_verified"
  | "synthetic_demo";

export interface AttributeSourceRecord {
  level: AttributeProvenanceLevel;
  sourceDocument: string;
  sourceUrl: string;
  sourceType: "irdai_filing" | "insurer_brochure" | "policy_wording" | "synthetic_fixture";
  effectiveDate?: string;
  lastVerifiedDate?: string;
  version: string;
}

export interface InsurerProfileMetadata {
  insurerId: string;
  officialName: string;
  shortCode: string;
  logoRef: string | null;
  irdaiRegNumber: string | null;
  reportingPeriod: string | null;
  isSyntheticDemo: boolean;
  dataOrigin: DataOrigin;
}

export interface CatalogFilterState {
  query: string;
  categories: InsuranceProduct["category"][];
  insurerIds: string[];
  maxIndicativeAnnualPremiumInr: number | null;
  minSumAssuredInr: number | null;
  minTenureYears: number | null;
  maxTenureYears: number | null;
  includeFilteredOutInCustomerMode: boolean;
  sortBy: CatalogSortOption;
}

export interface ProductCatalogOverlay {
  productId: string;
  minEntryAge: number;
  maxEntryAge: number;
  minSumAssuredInr: number;
  maxSumAssuredInr: number;
  minTenureYears: number;
  maxTenureYears: number;
  indicativeAnnualPremiumInr: number | null;
  claimSettlementRatioPercent: number | null;
  solvencyRatioNote: string | null;
  waitingPeriodSummary: string;
  riderOptionsSummary: string;
  surrenderOrPaidUpNote: string | null;
  suitabilityTagline: string;
  recommendedCustomerFitNote: string;
  exclusionsToNote: string[];
  uncertaintyNotices: string[];
  ruleAssumptions: string[];
  missingVerificationFields: string[];
  insurerMeta?: InsurerProfileMetadata;
  verificationLevel?: AttributeProvenanceLevel;
  metricProvenance?: {
    claimSettlementRatio: AttributeSourceRecord;
    solvencyRatio: AttributeSourceRecord;
    eligibilityAndPremium: AttributeSourceRecord;
  };
}

export type EnrichedInsuranceProduct = InsuranceProduct & {
  overlay: ProductCatalogOverlay;
};

export type ComparisonMatrixFieldKey =
  | "uin"
  | "category"
  | "insurer"
  | "entry_age_band"
  | "sum_assured_band"
  | "tenure_band"
  | "premium_payment_options"
  | "indicative_annual_premium"
  | "death_benefit_summary"
  | "maturity_benefit_summary"
  | "claim_settlement_ratio"
  | "solvency_ratio"
  | "waiting_period"
  | "grace_revival_terms"
  | "rider_options"
  | "surrender_paid_up"
  | "loan_tax_terms"
  | "key_exclusions"
  | "underwriting_notice"
  | "evidence_review_status";

export interface ComparisonMatrixCell {
  valueDisplay: string;
  status: "verified" | "synthetic_demo" | "unknown_not_verified";
  provenanceRef?: string;
}

export interface ComparisonMatrixRow {
  key: ComparisonMatrixFieldKey;
  label: string;
  cells: Record<string, ComparisonMatrixCell>;
  hasMaterialDifference: boolean;
}

export interface ComparisonMatrixResult {
  productIds: string[];
  rows: ComparisonMatrixRow[];
  caveatBanner: string;
  dataOrigin: DataOrigin;
}

export interface DiscoveryConsentGuardSummary {
  suitabilityGranted: boolean;
  aiAdvisoryGranted: boolean;
  personalizedRecommendationsAllowed: boolean;
  aiExplanationsAndQaAllowed: boolean;
  missingPurposes: ConsentPurpose[];
  blockedReasons: string[];
}

export interface HydratedDiscoveryContext {
  mode: DiscoveryAccessMode;
  isAuthenticatedSession: boolean;
  suitabilityConsentGranted: boolean;
  aiAdvisoryConsentGranted: boolean;
  profileSource:
    | "public_anonymous"
    | "onboarding_and_f3"
    | "f3_synthetic_baseline"
    | "insufficient_customer_profile";
  customerAge: number | null;
  annualIncomeInr: number | null;
  targetCoverGapInr: number | null;
  needsApproachCoverInr: number | null;
  hlvRecommendedCoverInr: number | null;
  statedAnnualBudgetInr: number | null;
  statedBudgetStatus: "known" | "zero" | "unknown" | "not_provided" | "not_applicable";
  preferredHorizonYears: number | null;
  retirementAge: number | null;
  dependentsCount: number | null;
  hasExistingEmployerGroupCover: boolean | null;
  missingRequiredFields: string[];
  notices: string[];
}

export interface DeterministicRuleCheck {
  ruleKey:
    | "entry_age"
    | "sum_assured_cover_fit"
    | "tenure_horizon_fit"
    | "budget_affordability"
    | "documented_category_fit";
  passed: boolean | null;
  explanation: string;
}

export interface DeterministicEligibilityAuditRow extends EligibilityFilterDecision {
  verdict: CatalogEligibilityVerdict;
  unverifiedAssumptions: string[];
  evaluatedRules: DeterministicRuleCheck[];
}

export interface SuitabilityFactorContribution {
  factorKey:
    | "coverage_adequacy"
    | "budget_fit"
    | "tenure_horizon_fit"
    | "clarity_and_documentation";
  label: string;
  scoreOutOf100: number;
  weightPercent: number;
  explanation: string;
  isDeterministicScore: true;
}

export interface EnrichedRecommendationCandidate {
  product: EnrichedInsuranceProduct;
  rank: number;
  compositeFitScore: number;
  factors: SuitabilityFactorContribution[];
  suitabilitySummary: string;
  whyRecommended: string[];
  exclusionsToNote: string[];
  uncertaintyNotices: string[];
  tradeOffSummary: string;
  aiPlainLanguageNarrative: string | null;
  aiNarrativeOrigin:
    | "mock_local_preview_template"
    | "live_verified_llm"
    | "deterministic_only"
    | "paused_ai_consent_revoked";
  underwritingNotice: "Subject to Insurer Medical & Financial Underwriting";
}

export interface EvaluationDisplayRun {
  runId: string;
  evaluationMode: DiscoveryAccessMode;
  outcomeState: RecommendationOutcomeState;
  missingInformationReasons: string[];
  hardFilterAudit: DeterministicEligibilityAuditRow[];
  recommendations: EnrichedRecommendationCandidate[];
  nonRecommendedSummary: Array<{ productId: string; productName: string; reason: string }>;
  underwritingCaveat: string;
  engineVersion: string;
  computedBy: "mock_local_preview_filter" | "python_deterministic_engine";
  aiExplanationSource: "mock_local_preview_template" | "live_verified_llm" | "paused";
  dataOrigin: DataOrigin;
  createdAt: string;
  isLocalPreviewSimulation: boolean;
  syntheticBaselineLabel?: string;
}

export interface RecommendationQaTurn {
  turnId: string;
  productId: string;
  question: string;
  answer: string;
  status: "answered_with_evidence" | "unknown_requires_review" | "paused_consent_required";
  citations: EvidenceSourceMetadata[];
  underwritingCaveat: string;
  dataOrigin:
    | "mock_local_preview_template"
    | "live_verified_llm"
    | "deterministic_grounded_fallback"
    | "synthetic_demo"
    | "paused_consent_required";
  createdAt: string;
}

export type RecommendationChallengeCategory =
  | "budget_mismatch"
  | "cover_amount_question"
  | "tenure_horizon_question"
  | "exclusion_concern"
  | "existing_policy_overlap"
  | "other";

export interface RecommendationChallengeReceipt {
  challengeId: string;
  runId: string;
  productId?: string;
  reasonCategory: RecommendationChallengeCategory;
  note: string;
  submittedAt: string;
  status: "recorded_local_preview" | "submitted_live";
  message: string;
}

export type DiscoveryCapabilityKey =
  | "catalog"
  | "comparison"
  | "recommendations"
  | "qa"
  | "challenge";

export interface CapabilityFeedbackState {
  status: "idle" | "loading" | "success" | "error" | "consent_paused";
  mode: "idle" | "local_preview_only" | "live_verified" | "failed" | "consent_paused";
  message: string | null;
}

export const PENDING_INS_F4_BACKEND_CONTRACTS = [
  "GET /api/v1/products (live vetted IRDAI / insurer catalog & provenance)",
  "GET /api/v1/products/{productId} (live product dossier & evidence citations)",
  "POST /api/v1/recommendations/evaluate (live Python deterministic filter + ML suitability ranking + LLM narrative)",
  "POST /api/v1/recommendations/{runId}/qa (live evidence-grounded per-plan Q&A)",
  "POST /api/v1/recommendations/{runId}/challenge (live customer challenge & advisor escalation)",
  "POST /api/v1/policylens/upload (live encrypted policy upload + async extraction queue)",
  "GET /api/v1/policylens/analyses/{analysisId} (live 4-layer extraction status & provenance polling)",
  "POST /api/v1/policylens/analyses/{analysisId}/verify-claim (live evidence-grounded claim verification)",
  "POST /api/v1/policylens/compare (live two-document structured policy clause diff)",
  "POST /api/v1/policylens/analyses/{analysisId}/human-review (live advisor review queue escalation)",
] as const;
