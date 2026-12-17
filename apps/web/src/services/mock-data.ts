import { MANDATORY_HF_MODELS, SYNTHETIC_DATASET_COUNTS } from "@navisure/shared-config";
import type {
  AdvisorDirectoryEntry,
  AuthProviderCapabilities,
  AvailabilitySlot,
  ConsentRecord,
  CustomerDiscoveryProfile,
  FinancialCalculationRun,
  InsuranceProduct,
  ModelHealthEntry,
  NotificationPreferences,
  PolicyLensDocumentAnalysis,
  RecommendationRun,
  VoiceProviderStatus,
} from "@navisure/shared-types";

const SYNTHETIC_RETRIEVAL_TS = "2026-12-10T00:00:00Z";

export const MOCK_AUTH_CAPABILITIES: AuthProviderCapabilities = {
  emailPassword: true,
  emailOtp: true,
  googleOAuth: true,
  mobileOtp: true,
  whatsappOtp: {
    enabled: false,
    reason: "Pending provider capability, approved templates, and Indian compliance verification.",
  },
};

export const MOCK_VOICE_STATUS: VoiceProviderStatus = {
  providerConfigured: false,
  inboundSupported: false,
  outboundSupported: false,
  complianceVerified: false,
  statusMessage:
    "Voice AI provider is not connected yet. Capability, consent, and applicable Indian requirements must be verified before activation.",
};

export const MOCK_CONSENTS: ConsentRecord[] = [
  {
    purpose: "financial_analysis",
    granted: true,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.0.0-draft",
    explanation: "Allow deterministic HLV & Needs Approach calculations on your submitted profile.",
  },
  {
    purpose: "ai_advisory",
    granted: true,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.1.0-draft",
    explanation:
      "Allow the unified AI advisor to explain deterministic financial calculations, AI-assisted insurance recommendation trade-offs, per-recommendation Q&A, and retrieved policy evidence.",
  },
  {
    purpose: "insurance_suitability_matching",
    granted: false,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.1.0-draft",
    explanation:
      "Allow NaviSuRe to evaluate your submitted profile against documented insurance eligibility rules and suitability criteria for personalized product discovery and recommendations.",
  },
  {
    purpose: "policy_document_intelligence",
    granted: false,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.1.0-draft",
    explanation:
      "Allow NaviSuRe PolicyLens to ingest, extract, verify claims against, and explain your uploaded policy documents with evidence provenance.",
  },
  {
    purpose: "voice_calling",
    granted: false,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.0.0-draft",
    explanation: "Voice calling remains disabled until explicit consent and verified provider readiness.",
  },
  {
    purpose: "email_notifications",
    granted: true,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.0.0-draft",
    explanation: "Optional email updates for calculation snapshots, reminders, and review notes.",
  },
  {
    purpose: "sms_notifications",
    granted: false,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.0.0-draft",
    explanation: "Optional SMS fallback alerts when email or in-app delivery is unavailable.",
  },
  {
    purpose: "whatsapp_notifications",
    granted: false,
    updatedAt: SYNTHETIC_RETRIEVAL_TS,
    version: "1.0.0-draft",
    explanation: "WhatsApp notifications remain disabled until provider templates and compliance are verified.",
  },
];

export interface SyntheticCustomerActivityItem {
  id: string;
  title: string;
  category: "discovery" | "calculation" | "policylens" | "consent";
  summary: string;
  timestamp: string;
  dataOrigin: "synthetic_demo";
}

export const SYNTHETIC_CUSTOMER_ACTIVITY: SyntheticCustomerActivityItem[] = [
  {
    id: "syn-act-1",
    title: "Synthetic Discovery Snapshot Loaded",
    category: "discovery",
    summary: "Demo fixture profile at 85% completion with 2 missing confirmations flagged.",
    timestamp: SYNTHETIC_RETRIEVAL_TS,
    dataOrigin: "synthetic_demo",
  },
  {
    id: "syn-act-2",
    title: "Deterministic Needs Fixture Logged",
    category: "calculation",
    summary: "Fixture protection gap INR 1,83,50,000 computed by mock engine 0.0.0-f0-mock-fixture.",
    timestamp: SYNTHETIC_RETRIEVAL_TS,
    dataOrigin: "synthetic_demo",
  },
  {
    id: "syn-act-3",
    title: "PolicyLens Excerpt Flagged Unknown",
    category: "policylens",
    summary: "Job-loss claim on synthetic-sample-term-policy.pdf marked Unknown / Requires Human Review.",
    timestamp: SYNTHETIC_RETRIEVAL_TS,
    dataOrigin: "synthetic_demo",
  },
];

export const MOCK_DISCOVERY_PROFILE: CustomerDiscoveryProfile = {
  profileId: "syn-profile-001",
  ageYears: 32,
  occupation: "Software Engineer (Synthetic Fixture)",
  employmentStatus: "salaried",
  annualIncomeInr: 1_800_000,
  monthlyIncomeInr: 150_000,
  monthlyHouseholdExpensesInr: 65_000,
  monthlyPersonalExpensesInr: 20_000,
  retirementAge: 60,
  preferredPolicyDurationYears: 28,
  annualPremiumBudgetInr: 36_000,
  tobaccoUse: false,
  dependents: [
    { id: "dep-1", relationship: "spouse", ageYears: 30, financiallyDependent: true },
    {
      id: "dep-2",
      relationship: "child",
      ageYears: 4,
      financiallyDependent: true,
      educationGoalInr: 2_500_000,
      targetYear: 2040,
    },
  ],
  assets: [
    {
      id: "ast-1",
      category: "cash_bank",
      amountInr: 450_000,
      isLiquid: true,
      eligibleForCoverOffset: true,
    },
    {
      id: "ast-2",
      category: "real_estate",
      amountInr: 5_500_000,
      isLiquid: false,
      eligibleForCoverOffset: false,
    },
  ],
  liabilities: [
    {
      id: "lia-1",
      category: "home_loan",
      outstandingInr: 3_800_000,
      monthlyEmiInr: 34_000,
      remainingMonths: 180,
    },
  ],
  goals: [
    {
      id: "gol-1",
      title: "Child Higher Education (Synthetic Goal)",
      targetAmountInr: 2_500_000,
      targetYear: 2040,
      priority: "essential",
    },
  ],
  existingCovers: [
    {
      id: "cov-1",
      policyType: "group_term",
      sumAssuredInr: 2_000_000,
      annualPremiumInr: 0,
      remainingYears: 1,
    },
  ],
  completionPercent: 85,
  missingFields: ["exact_date_of_birth", "spouse_income_confirmation"],
  updatedAt: SYNTHETIC_RETRIEVAL_TS,
  dataOrigin: "synthetic_demo",
};

export const MOCK_CALCULATION_RUN: FinancialCalculationRun = {
  runId: "syn-calc-001",
  profileSnapshotId: "syn-profile-001",
  hlvRecommendedCoverInr: 21_500_000,
  needsApproachCoverInr: 20_350_000,
  itemizedBreakdown: {
    incomeReplacementInr: 16_500_000,
    liabilitiesToClearInr: 3_800_000,
    educationAndLongTermGoalsInr: 2_500_000,
    eligibleLiquidAssetsOffsetInr: 450_000,
    existingLifeCoverOffsetInr: 2_000_000,
  },
  netRequiredCoverInr: 20_350_000,
  protectionGapInr: 18_350_000,
  recommendedTenureYears: 28,
  estimatedAffordablePremiumInr: 26_400,
  affordabilityStatus: "within_budget",
  provenance: {
    engineVersion: "0.0.0-f0-mock-fixture",
    computedBy: "mock_deterministic_fixture",
    computedAt: SYNTHETIC_RETRIEVAL_TS,
    assumptions: {
      realDiscountRatePercent: 2.5,
      illiquidRealEstateExcludedFromOffset: true,
      employerGroupCoverExcludedLongTermWarning: true,
    },
    missingInputs: ["exact_date_of_birth", "spouse_income_confirmation"],
    limitations: [
      "Synthetic Stage-F0 demonstration fixture — live Python financial engine integration occurs in Stage F3/F8.",
      "Life insurance does not cover health hospitalization or involuntary job-loss income replacement.",
    ],
    dataOrigin: "mock_adapter",
  },
};

export const SYNTHETIC_PRODUCTS: InsuranceProduct[] = Array.from(
  { length: SYNTHETIC_DATASET_COUNTS.products },
  (_, index) => {
    const num = index + 1;
    const category =
      num <= 9
        ? "pure_term"
        : num <= 12
          ? "term_return_of_premium"
          : num === 13
            ? "whole_life"
            : "savings_hybrid";

    return {
      productId: `syn-prod-${String(num).padStart(2, "0")}`,
      insurerName: `Synthetic Insurer ${String.fromCharCode(65 + (index % 5))} (Demo Only)`,
      productName: `NaviDemo Shield Plan ${num}`,
      category,
      minEntryAge: 18,
      maxEntryAge: 65,
      minSumAssuredInr: 2_500_000,
      maxSumAssuredInr: 50_000_000,
      minTenureYears: 10,
      maxTenureYears: 40,
      indicativeAnnualPremiumInr: 18_000 + index * 1_850,
      keyBenefits: ["Death benefit payout (synthetic sample)", "Terminal illness clause (verify wording)"],
      keyExclusions: ["First-year suicide clause per standard synthetic template", "Undisclosed pre-existing conditions"],
      limitations: ["Synthetic hackathon fixture — not an active insurer contract."],
      evidence: {
        publisher: "Synthetic Hackathon Fixture Registry",
        sourceUrl: "urn:navisure:synthetic:catalog",
        documentTitle: `Synthetic Policy Summary #${num}`,
        productVersion: "2026.1-synthetic",
        retrievalTimestamp: SYNTHETIC_RETRIEVAL_TS,
        checksum: `syn-sha256-${String(num).padStart(4, "0")}`,
        pageNumber: 1,
        sectionRef: "Section 1 — Synthetic Overview",
        reviewStatus: "synthetic_fixture",
      },
      isSyntheticFixture: true,
      dataOrigin: "synthetic_demo",
    };
  },
);

export const MOCK_RECOMMENDATION_RUN: RecommendationRun = {
  runId: "syn-rec-001",
  outcomeState: "matched",
  missingInformationReasons: [],
  hardFilterAudit: [
    {
      productId: "syn-prod-01",
      productName: "NaviDemo Shield Plan 1",
      eligible: true,
      suitable: true,
      reasons: ["Entry age 32 within 18–65", "Budget >= indicative premium", "Pure term matches protection gap"],
    },
    {
      productId: "syn-prod-14",
      productName: "NaviDemo Shield Plan 14",
      eligible: true,
      suitable: false,
      reasons: ["Filtered out by suitability rule: savings hybrid exceeds budget for target cover"],
    },
  ],
  recommendations: [
    {
      product: SYNTHETIC_PRODUCTS[0]!,
      rank: 1,
      suitabilitySummary: "Suitable synthetic pure-term match within annual budget.",
      whyRecommended: ["Covers INR 2 Cr+ gap", "28-year tenure matches retirement horizon"],
      exclusionsToNote: ["First-year exclusions apply per synthetic wording"],
      uncertaintyNotices: ["Confirm exact medical underwriting & spouse income prior to application."],
    },
  ],
  nonRecommendedSummary: [
    {
      productId: "syn-prod-14",
      productName: "NaviDemo Shield Plan 14",
      reason: "Excluded by deterministic suitability filter prior to ranking.",
    },
  ],
  createdAt: SYNTHETIC_RETRIEVAL_TS,
  dataOrigin: "mock_adapter",
};

export const MOCK_POLICYLENS_ANALYSES: PolicyLensDocumentAnalysis[] = [
  {
    analysisId: "syn-policylens-001",
    fileName: "synthetic-sample-term-policy.pdf",
    extractionStatus: "completed",
    sections: [
      {
        sectionName: "Death Benefit Clause",
        category: "benefits",
        verbatimWording:
          "[Synthetic Wording] Upon death of the Life Assured during the Policy Term while the policy is in force, Sum Assured on Death is payable.",
        plainLanguageSummary: "Pays the covered lump sum to nominees if the policy is active.",
        citation: {
          publisher: "Synthetic Hackathon Fixture Registry",
          sourceUrl: "urn:navisure:synthetic:policylens:1",
          documentTitle: "synthetic-sample-term-policy.pdf",
          productVersion: "1.0-synthetic",
          retrievalTimestamp: SYNTHETIC_RETRIEVAL_TS,
          checksum: "syn-doc-001",
          pageNumber: 3,
          sectionRef: "Clause 2.1",
          parserOrOcrVersion: "mock-f0",
          extractionConfidence: 0.96,
          reviewStatus: "synthetic_fixture",
        },
      },
    ],
    conflictsDetected: [],
    missingInformation: ["Claim settlement turnaround SLA not stated in uploaded excerpt."],
    claims: [
      {
        claimId: "claim-1",
        claimText: "Does this synthetic policy cover involuntary job loss?",
        verdict: "unknown_requires_review",
        aiExplanation:
          "No evidence of involuntary job-loss coverage appears in the excerpt. Life insurance typically does not insure job loss; marked Unknown / Requires Human Review.",
        requiresHumanReview: true,
      },
    ],
    dataOrigin: "mock_adapter",
  },
];

export const SYNTHETIC_ADVISORS: AdvisorDirectoryEntry[] = Array.from(
  { length: SYNTHETIC_DATASET_COUNTS.advisors },
  (_, index) => ({
    advisorId: `syn-adv-${String(index + 1).padStart(2, "0")}`,
    fullName: `Synthetic Advisor ${index + 1} (Demo)`,
    verificationStatus: index < 13 ? "verified" : "pending_verification",
    specializations: index % 2 === 0 ? ["Term Protection", "Family Needs"] : ["Loan Cover", "Policy Review"],
    languages: index % 3 === 0 ? ["en", "hi"] : index % 3 === 1 ? ["en", "te"] : ["en", "ta"],
    yearsExperience: 4 + (index % 10),
    isSyntheticFixture: true,
    dataOrigin: "synthetic_demo",
  }),
);

export const MOCK_ADVISOR_SLOTS: AvailabilitySlot[] = [
  {
    slotId: "syn-slot-01",
    advisorId: "syn-adv-01",
    startsAt: "2026-12-12T10:00:00+05:30",
    endsAt: "2026-12-12T10:30:00+05:30",
    isBooked: false,
  },
  {
    slotId: "syn-slot-02",
    advisorId: "syn-adv-01",
    startsAt: "2026-12-12T11:00:00+05:30",
    endsAt: "2026-12-12T11:30:00+05:30",
    isBooked: true,
  },
];

export const MOCK_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  emailEnabled: true,
  inAppEnabled: true,
  smsFallbackEnabled: false,
  whatsappEnabled: false,
  whatsappProviderSupported: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "08:00",
  maxPerWeek: 3,
  optedOutAll: false,
};

export const MOCK_MODEL_HEALTH: ModelHealthEntry[] = MANDATORY_HF_MODELS.map((model) => ({
  modelId: model.id,
  purpose: model.purpose,
  status: "not_deployed",
  notes: `${model.priority}. Listed in ML Model Registry; not yet trained or deployed in Stage F0.`,
}));
