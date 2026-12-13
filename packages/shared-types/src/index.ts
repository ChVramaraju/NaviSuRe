import type { AppRole, SupportedLocale } from "@navisure/shared-config";

export type DataOrigin = "synthetic_demo" | "mock_adapter" | "live_verified";
export type ThemePreference = "light" | "dark" | "system";

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  role: AppRole;
  preferredLocale: SupportedLocale;
  verifiedMethods: Array<"email_password" | "email_otp" | "mobile_otp" | "google_oauth">;
  dataOrigin: DataOrigin;
}

export interface AuthProviderCapabilities {
  emailPassword: boolean;
  emailOtp: boolean;
  googleOAuth: boolean;
  mobileOtp: boolean;
  whatsappOtp: {
    enabled: boolean;
    reason: string;
  };
}

export type ConsentPurpose =
  | "financial_analysis"
  | "ai_advisory"
  | "insurance_suitability_matching"
  | "policy_document_intelligence"
  | "voice_calling"
  | "email_notifications"
  | "sms_notifications"
  | "whatsapp_notifications";

export interface ConsentRecord {
  purpose: ConsentPurpose;
  granted: boolean;
  updatedAt: string;
  version: string;
  explanation: string;
}

export interface Dependent {
  id: string;
  relationship: "spouse" | "child" | "parent" | "sibling" | "other";
  ageYears: number;
  financiallyDependent: boolean;
  educationGoalInr?: number;
  targetYear?: number;
}

export interface AssetItem {
  id: string;
  category: "cash_bank" | "fd_debt" | "equity_mf" | "pf_ppf" | "real_estate" | "gold" | "other";
  amountInr: number;
  isLiquid: boolean;
  eligibleForCoverOffset: boolean;
}

export interface LiabilityItem {
  id: string;
  category: "home_loan" | "education_loan" | "personal_loan" | "vehicle_loan" | "other";
  outstandingInr: number;
  monthlyEmiInr: number;
  remainingMonths: number;
}

export interface FinancialGoal {
  id: string;
  title: string;
  targetAmountInr: number;
  targetYear: number;
  priority: "essential" | "important" | "aspirational";
}

export interface ExistingCoverItem {
  id: string;
  policyType: "term_life" | "endowment" | "ulip" | "group_term" | "other_life";
  sumAssuredInr: number;
  annualPremiumInr: number;
  remainingYears: number;
}

export interface CustomerDiscoveryProfile {
  profileId: string;
  ageYears: number;
  dateOfBirth?: string;
  occupation: string;
  employmentStatus: "salaried" | "self_employed" | "business" | "homemaker" | "retired" | "other";
  annualIncomeInr: number;
  monthlyIncomeInr: number;
  monthlyHouseholdExpensesInr: number;
  monthlyPersonalExpensesInr: number;
  retirementAge: number;
  preferredPolicyDurationYears: number;
  annualPremiumBudgetInr: number;
  tobaccoUse: boolean;
  dependents: Dependent[];
  assets: AssetItem[];
  liabilities: LiabilityItem[];
  goals: FinancialGoal[];
  existingCovers: ExistingCoverItem[];
  completionPercent: number;
  missingFields: string[];
  updatedAt: string;
  dataOrigin: DataOrigin;
}

export interface CalculationProvenance {
  engineVersion: string;
  computedBy: "python_deterministic_engine" | "mock_deterministic_fixture";
  computedAt: string;
  assumptions: Record<string, string | number | boolean>;
  missingInputs: string[];
  limitations: string[];
  dataOrigin: DataOrigin;
}

export interface FinancialCalculationRun {
  runId: string;
  profileSnapshotId: string;
  hlvRecommendedCoverInr: number;
  needsApproachCoverInr: number;
  itemizedBreakdown: {
    incomeReplacementInr: number;
    liabilitiesToClearInr: number;
    educationAndLongTermGoalsInr: number;
    eligibleLiquidAssetsOffsetInr: number;
    existingLifeCoverOffsetInr: number;
  };
  netRequiredCoverInr: number;
  protectionGapInr: number;
  recommendedTenureYears: number;
  estimatedAffordablePremiumInr: number;
  affordabilityStatus: "within_budget" | "stretched" | "exceeds_budget";
  provenance: CalculationProvenance;
}

export interface FutureShieldScenarioInput {
  incomeShockPercent: number;
  expenseIncreasePercent: number;
  tenureYears: number;
  proposedCoverInr: number;
}

export interface FutureShieldScenarioResult {
  scenarioId: string;
  input: FutureShieldScenarioInput;
  baselineShortfallInr: number;
  stressedShortfallInr: number;
  monthlySurplusBeforeInr: number;
  monthlySurplusAfterInr: number;
  premiumAffordabilityFlag: "sustainable_in_scenario" | "strained_in_scenario" | "unaffordable_in_scenario";
  isHypotheticalSensitivityOnly: true;
  assumptionsAndLimitations: string[];
  dataOrigin: DataOrigin;
}

export interface EvidenceSourceMetadata {
  publisher: string;
  sourceUrl: string;
  documentTitle: string;
  productVersion: string;
  effectiveDate?: string;
  retrievalTimestamp: string;
  checksum: string;
  pageNumber?: number;
  sectionRef?: string;
  parserOrOcrVersion?: string;
  extractionConfidence?: number;
  reviewStatus: "verified" | "requires_human_review" | "synthetic_fixture";
}

export interface InsuranceProduct {
  productId: string;
  insurerName: string;
  productName: string;
  category: "pure_term" | "term_return_of_premium" | "whole_life" | "savings_hybrid";
  minEntryAge: number;
  maxEntryAge: number;
  minSumAssuredInr: number;
  maxSumAssuredInr: number;
  minTenureYears: number;
  maxTenureYears: number;
  indicativeAnnualPremiumInr?: number;
  keyBenefits: string[];
  keyExclusions: string[];
  limitations: string[];
  evidence: EvidenceSourceMetadata;
  isSyntheticFixture: boolean;
  dataOrigin: DataOrigin;
}

export type RecommendationOutcomeState = "matched" | "no_match" | "insufficient_information";

export interface EligibilityFilterDecision {
  productId: string;
  productName: string;
  eligible: boolean;
  suitable: boolean;
  reasons: string[];
}

export interface RecommendationCandidate {
  product: InsuranceProduct;
  rank: number;
  suitabilitySummary: string;
  whyRecommended: string[];
  exclusionsToNote: string[];
  uncertaintyNotices: string[];
}

export interface RecommendationRun {
  runId: string;
  outcomeState: RecommendationOutcomeState;
  missingInformationReasons: string[];
  hardFilterAudit: EligibilityFilterDecision[];
  recommendations: RecommendationCandidate[];
  nonRecommendedSummary: Array<{ productId: string; productName: string; reason: string }>;
  createdAt: string;
  dataOrigin: DataOrigin;
}

export interface PolicyClaimVerification {
  claimId: string;
  claimText: string;
  verdict: "supported" | "contradicted" | "unknown_requires_review";
  verbatimPolicyExcerpt?: string;
  aiExplanation: string;
  requiresHumanReview: boolean;
  citation?: EvidenceSourceMetadata;
}

export interface PolicyLensDocumentAnalysis {
  analysisId: string;
  fileName: string;
  extractionStatus: "queued" | "extracting" | "layout_analyzing" | "completed" | "failed" | "requires_review";
  sections: Array<{
    sectionName: string;
    category: "benefits" | "conditions" | "exclusions" | "waiting_period" | "other";
    verbatimWording: string;
    plainLanguageSummary: string;
    citation: EvidenceSourceMetadata;
  }>;
  conflictsDetected: string[];
  missingInformation: string[];
  claims: PolicyClaimVerification[];
  dataOrigin: DataOrigin;
}

export interface AdvisorMessage {
  messageId: string;
  role: "user" | "assistant" | "system_notice";
  content: string;
  createdAt: string;
  citations?: EvidenceSourceMetadata[];
  engineRunId?: string;
  locale: SupportedLocale;
}

export interface VoiceProviderStatus {
  providerConfigured: boolean;
  inboundSupported: boolean;
  outboundSupported: boolean;
  complianceVerified: boolean;
  statusMessage: string;
}

export interface AdvisorDirectoryEntry {
  advisorId: string;
  fullName: string;
  verificationStatus: "verified" | "pending_verification" | "suspended";
  specializations: string[];
  languages: SupportedLocale[];
  yearsExperience: number;
  isSyntheticFixture: boolean;
  dataOrigin: DataOrigin;
}

export interface AvailabilitySlot {
  slotId: string;
  advisorId: string;
  startsAt: string;
  endsAt: string;
  isBooked: boolean;
}

export interface AppointmentRecord {
  appointmentId: string;
  customerId: string;
  advisorId: string;
  advisorName: string;
  slotId: string;
  startsAt: string;
  endsAt: string;
  status: "requested" | "confirmed" | "rescheduled" | "cancelled" | "completed";
  dataOrigin: DataOrigin;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  smsFallbackEnabled: boolean;
  whatsappEnabled: boolean;
  whatsappProviderSupported: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  maxPerWeek: number;
  optedOutAll: boolean;
}

export interface ModelHealthEntry {
  modelId: string;
  purpose: string;
  status: "not_deployed" | "pretrained_evaluated" | "fine_tuned_evaluated" | "live";
  notes: string;
}
