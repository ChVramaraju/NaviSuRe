import { z } from "zod";
import type { CatalogFilterState, RecommendationChallengeCategory } from "./insuranceDiscoveryTypes";

export const INSURANCE_PRODUCT_CATEGORIES = [
  "pure_term",
  "term_return_of_premium",
  "whole_life",
  "savings_hybrid",
] as const;

export const CATALOG_SORT_OPTIONS = [
  "featured_order",
  "premium_asc",
  "premium_desc",
  "cover_desc",
  "suitability_rank",
] as const;

export const catalogFilterSchema = z.object({
  query: z.string().trim().max(120, "Search query cannot exceed 120 characters."),
  categories: z.array(z.enum(INSURANCE_PRODUCT_CATEGORIES)),
  insurerIds: z.array(z.string().trim().min(1)).default([]),
  maxIndicativeAnnualPremiumInr: z
    .number()
    .finite()
    .min(1_000)
    .max(10_000_000)
    .nullable(),
  minSumAssuredInr: z.number().finite().min(0).max(500_000_000).nullable(),
  minTenureYears: z.number().int().min(1).max(60).nullable(),
  maxTenureYears: z.number().int().min(1).max(60).nullable(),
  includeFilteredOutInCustomerMode: z.boolean(),
  sortBy: z.enum(CATALOG_SORT_OPTIONS),
});

export function createDefaultCatalogFilters(): CatalogFilterState {
  return {
    query: "",
    categories: [],
    insurerIds: [],
    maxIndicativeAnnualPremiumInr: null,
    minSumAssuredInr: null,
    minTenureYears: null,
    maxTenureYears: null,
    includeFilteredOutInCustomerMode: true,
    sortBy: "featured_order",
  };
}

export const shortlistSelectionSchema = z
  .array(z.string().trim().min(1))
  .min(1, "Select at least 1 plan to shortlist.")
  .max(4, "Comparison supports up to 4 shortlisted plans side-by-side.")
  .refine((ids) => new Set(ids).size === ids.length, "Shortlisted plan IDs must be unique.");

export const productDetailQuerySchema = z.object({
  productId: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/, "Invalid product identifier format."),
});

export const recommendationQaInputSchema = z.object({
  productId: z.string().trim().min(1, "Select a product before asking a question."),
  question: z
    .string()
    .trim()
    .min(4, "Enter a brief question (at least 4 characters) about this plan.")
    .max(320, "Keep questions under 320 characters."),
});

export const RECOMMENDATION_CHALLENGE_CATEGORIES: RecommendationChallengeCategory[] = [
  "budget_mismatch",
  "cover_amount_question",
  "tenure_horizon_question",
  "exclusion_concern",
  "existing_policy_overlap",
  "other",
];

export const recommendationChallengeSchema = z.object({
  runId: z.string().trim().min(1),
  productId: z.string().trim().min(1).optional(),
  reasonCategory: z.enum([
    "budget_mismatch",
    "cover_amount_question",
    "tenure_horizon_question",
    "exclusion_concern",
    "existing_policy_overlap",
    "other",
  ]),
  note: z
    .string()
    .trim()
    .min(8, "Describe why the recommendation feels inaccurate or what assumption changed.")
    .max(500, "Challenge description must be 500 characters or fewer."),
});

const evidenceMetadataSchema = z.object({
  publisher: z.string().min(1),
  sourceUrl: z.string().min(1),
  documentTitle: z.string().min(1),
  productVersion: z.string().min(1),
  effectiveDate: z.string().optional(),
  retrievalTimestamp: z.string().min(1),
  checksum: z.string().min(1),
  pageNumber: z.number().int().min(1).optional(),
  sectionRef: z.string().optional(),
  parserOrOcrVersion: z.string().optional(),
  extractionConfidence: z.number().min(0).max(1).optional(),
  reviewStatus: z.enum(["verified", "requires_human_review", "synthetic_fixture"]),
});

const productExtractionEvidenceItemSchema = z.object({
  fieldKey: z.string(),
  extractedValueText: z.string().nullable().default(null),
  sourceUrl: z.string().nullish().transform((v) => v ?? ""),
  documentName: z.string().nullish().transform((v) => v ?? ""),
  pageNumber: z.number().int().nullish(),
  sectionRef: z.string().nullish(),
  supportingText: z.string().nullish().transform((v) => v ?? ""),
  extractionMethod: z.string().nullish().transform((v) => v ?? "deterministic"),
  confidence: z.number().nullish(),
  verificationStatus: z.enum(["pending_review", "verified", "rejected", "conflicting", "unknown"]),
  verifiedAt: z.string().nullish(),
});

const liveInsuranceProductSchema = z.object({
  productId: z.string().min(1),
  insurerCode: z.string().optional(),
  insurerId: z.string().optional(),
  insurerName: z.string().min(1),
  productName: z.string().min(1),
  category: z.enum(INSURANCE_PRODUCT_CATEGORIES),
  minEntryAge: z.number().int().min(0),
  maxEntryAge: z.number().int().max(100),
  maxMaturityAge: z.number().int().nullish(),
  minSumAssuredInr: z.number().finite().min(0),
  maxSumAssuredInr: z.number().finite().min(0),
  minTenureYears: z.number().int().min(1),
  maxTenureYears: z.number().int().max(100),
  indicativeAnnualPremiumInr: z
    .number()
    .finite()
    .min(0)
    .nullish()
    .transform((v) => v ?? undefined),
  keyBenefits: z.array(z.string()),
  keyExclusions: z.array(z.string()),
  limitations: z.array(z.string()),
  uin: z.string().nullish(),
  productType: z.string().nullish(),
  planVariant: z.string().nullish(),
  brochureUrl: z.string().nullish(),
  policyWordingUrl: z.string().nullish(),
  prospectusUrl: z.string().nullish(),
  pidUrl: z.string().nullish(),
  archivedDocumentPath: z.string().nullish(),
  premiumPaymentTermSummary: z.string().nullish(),
  premiumPaymentFrequencies: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  premiumPaymentOptions: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  deathBenefitSummary: z.string().nullish(),
  maturityBenefitSummary: z.string().nullish(),
  survivalBenefitSummary: z.string().nullish(),
  guaranteedBenefitsSummary: z.string().nullish(),
  nonGuaranteedBenefitsSummary: z.string().nullish(),
  bonusInfo: z.string().nullish(),
  ridersAvailable: z
    .array(
      z.object({
        name: z.string(),
        description: z.string().nullish(),
        eligibilityNote: z.string().nullish(),
        uin: z.string().nullish(),
      }),
    )
    .nullish()
    .transform((v) => v ?? undefined),
  riderEligibilitySummary: z.string().nullish(),
  conditionsSummary: z.string().nullish(),
  surrenderProvisions: z.string().nullish(),
  loanProvisions: z.string().nullish(),
  gracePeriodSummary: z.string().nullish(),
  revivalConditions: z.string().nullish(),
  taxInformation: z.string().nullish(),
  premiumNotes: z.string().nullish(),
  availabilityConditions: z.string().nullish(),
  isQuoteApiSupported: z.boolean().optional(),
  variantOptions: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? undefined),
  fieldEvidence: z
    .array(productExtractionEvidenceItemSchema)
    .nullish()
    .transform((v) => v ?? undefined),
  evidence: evidenceMetadataSchema,
  isSyntheticFixture: z.boolean(),
  dataOrigin: z.enum(["live_verified", "synthetic_demo", "mock_adapter"]),
});

export const liveInsurerDirectoryResponseSchema = z.object({
  insurers: z.array(
    z.object({
      insurerId: z.string().min(1),
      displayName: z.string().min(1),
      legalName: z.string().nullish(),
      brandName: z.string().nullish(),
      shortCode: z.string().nullish(),
      category: z.string(),
      regulatoryRef: z.string(),
      readinessState: z.string(),
      maintenanceHold: z.boolean().default(false),
      supportedCategories: z.array(z.string()).default([]),
      freshnessNote: z.string().nullish(),
      websiteUrl: z.string().nullish(),
      companyDescription: z.string().nullish(),
      customerServiceSummary: z.string().nullish(),
      contactDetails: z.record(z.string(), z.unknown()).nullish(),
      sourceUrls: z.array(z.string()).default([]),
      verifiedAt: z.string().nullish(),
      lastCheckedAt: z.string().nullish(),
      isSyntheticFixture: z.boolean(),
      dataOrigin: z.enum(["live_verified", "synthetic_demo", "mock_adapter"]),
      publishedProductCount: z.number().int().default(0),
      underReviewProductCount: z.number().int().default(0),
    }),
  ),
});

export const liveCatalogResponseSchema = z.object({
  dataOrigin: z.enum(["live_verified", "synthetic_demo", "mixed"]),
  products: z.array(liveInsuranceProductSchema),
});

export const liveRecommendationRunSchema = z.object({
  runId: z.string().min(1),
  evaluationMode: z.literal("authenticated_customer"),
  outcomeState: z.enum(["matched", "no_match", "insufficient_information"]),
  missingInformationReasons: z.array(z.string()),
  engineVersion: z
    .string()
    .min(1)
    .refine(
      (v) => !v.toLowerCase().includes("mock"),
      "Live recommendation engineVersion cannot report a mock identifier.",
    ),
  computedBy: z.literal("python_deterministic_engine"),
  aiExplanationSource: z.enum(["live_verified_llm", "paused"]),
  dataOrigin: z.literal("live_verified"),
  createdAt: z.string().min(1),
  underwritingCaveat: z.string().min(1),
  hardFilterAudit: z.array(
    z.object({
      productId: z.string().min(1),
      productName: z.string().min(1),
      eligible: z.boolean(),
      suitable: z.boolean(),
      verdict: z.enum(["eligible_and_suitable", "filtered_out", "insufficient_information"]),
      reasons: z.array(z.string()),
      unverifiedAssumptions: z.array(z.string()).default([]),
      evaluatedRules: z
        .array(
          z.object({
            ruleKey: z.enum([
              "entry_age",
              "sum_assured_cover_fit",
              "tenure_horizon_fit",
              "budget_affordability",
              "documented_category_fit",
            ]),
            passed: z.boolean().nullable(),
            explanation: z.string().min(1),
          }),
        )
        .default([]),
    }),
  ),
  recommendations: z.array(
    z.object({
      product: liveInsuranceProductSchema,
      rank: z.number().int().min(1),
      compositeFitScore: z.number().min(0).max(100),
      suitabilitySummary: z.string().min(1),
      whyRecommended: z.array(z.string()),
      exclusionsToNote: z.array(z.string()),
      uncertaintyNotices: z.array(z.string()),
      tradeOffSummary: z.string().min(1),
      aiPlainLanguageNarrative: z.string().nullable(),
      aiNarrativeOrigin: z.enum([
        "live_verified_llm",
        "deterministic_only",
        "paused_ai_consent_revoked",
      ]),
      underwritingNotice: z.literal("Subject to Insurer Medical & Financial Underwriting"),
      factors: z.array(
        z.object({
          factorKey: z.enum([
            "coverage_adequacy",
            "budget_fit",
            "tenure_horizon_fit",
            "clarity_and_documentation",
          ]),
          label: z.string().min(1),
          scoreOutOf100: z.number().min(0).max(100),
          weightPercent: z.number().min(0).max(100),
          explanation: z.string().min(1),
          isDeterministicScore: z.literal(true),
        }),
      ),
    }),
  ),
  nonRecommendedSummary: z.array(
    z.object({
      productId: z.string().min(1),
      productName: z.string().min(1),
      reason: z.string().min(1),
    }),
  ),
});

export const livePlanQaResponseSchema = z.object({
  turnId: z.string().min(1),
  productId: z.string().min(1),
  question: z.string().min(1),
  answer: z.string().min(1),
  status: z.enum(["answered_with_evidence", "unknown_requires_review", "paused_consent_required"]),
  citations: z.array(evidenceMetadataSchema),
  underwritingCaveat: z.string().min(1),
  dataOrigin: z.enum([
    "live_verified_llm",
    "deterministic_grounded_fallback",
    "synthetic_demo",
    "paused_consent_required",
  ]),
  createdAt: z.string().min(1),
});
